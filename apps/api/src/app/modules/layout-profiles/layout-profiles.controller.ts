import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CommunityAuth } from '@dissipate/common/decorators/community-auth.decorator';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { LayoutProfileRepository } from './layout-profiles.repository';

interface CreateLayoutProfileDto {
  user_id?: string;
  name: string;
  page: string;
  layout_type?: string;
  layout_data?: unknown;
  is_default?: boolean;
  is_shared?: boolean;
  role_default?: string;
}

interface UpdateLayoutProfileDto {
  name?: string;
  layout_data?: unknown;
  is_default?: boolean;
  is_shared?: boolean;
  role_default?: string;
}

/**
 * Layout profiles are guest sessions: unauthenticated browsers must be
 * able to read the shipped defaults and any shared profiles so the
 * dashboard renders without a login. Mutations require a real user —
 * @CommunityAuth() keeps create/update/delete/set-default behind the
 * JWT guard, so req.user.sub is always defined for ownership checks.
 *
 * GET /v1/layout-profiles is public; anonymous callers get
 * {user: [], defaults: [...], shared: [...]}. Authenticated callers
 * additionally get their own user-scoped profiles.
 */
@ApiTags('Layout Profiles')
@Controller({ path: 'layout-profiles', version: '1' })
export class LayoutProfileController {
  constructor(private readonly repo: LayoutProfileRepository) {}

  @Public()
  @Get()
  async list(@Query('page') page: string, @Request() req: any) {
    const userId: string | undefined = req.user?.sub;
    const [userProfiles, defaults, shared] = await Promise.all([
      userId ? this.repo.findByUserAndPage(userId, page) : Promise.resolve([]),
      this.repo.findDefaults(page),
      this.repo.findShared(page),
    ]);

    // Deduplicate: user profiles may also be shared
    const userIds = new Set(userProfiles.map((p) => p.id));
    const deduplicatedShared = shared.filter((p) => !userIds.has(p.id));

    return {
      user: userProfiles,
      defaults,
      shared: deduplicatedShared,
    };
  }

  @CommunityAuth()
  @Post()
  async create(@Body() dto: CreateLayoutProfileDto, @Request() req: any) {
    return this.repo.create({
      user_id: req.user.sub,
      name: dto.name,
      page: dto.page,
      layout_type: dto.layout_type ?? 'grid',
      layout_data: (dto.layout_data ?? {}) as Record<string, unknown>,
      is_default: dto.is_default ?? false,
      is_shared: dto.is_shared ?? false,
      role_default: dto.role_default ?? null,
    });
  }

  @CommunityAuth()
  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLayoutProfileDto,
    @Request() req: any
  ) {
    const updateData: Record<string, unknown> = {};
    if (dto.name !== undefined) updateData['name'] = dto.name;
    if (dto.layout_data !== undefined)
      updateData['layout_data'] = dto.layout_data as Record<string, unknown>;
    if (dto.is_default !== undefined) updateData['is_default'] = dto.is_default;
    if (dto.is_shared !== undefined) updateData['is_shared'] = dto.is_shared;
    if (dto.role_default !== undefined) updateData['role_default'] = dto.role_default;
    return this.repo.update(id, updateData, req.user.sub);
  }

  @CommunityAuth()
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Request() req: any): Promise<void> {
    await this.repo.delete(id, req.user.sub);
  }

  @CommunityAuth()
  @Post(':id/set-default')
  @HttpCode(200)
  async setDefault(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    const profile = await this.repo.findById(id);
    if (!profile) {
      return { error: 'Profile not found' };
    }
    if (profile.user_id !== req.user.sub) {
      return { error: 'Cannot set default for a profile you do not own' };
    }
    await this.repo.setDefault(req.user.sub, profile.page, id);
    return { status: 'ok', profile_id: id };
  }
}
