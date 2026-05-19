import { Injectable } from '@nestjs/common';
import { AuditRepository, LogEntryParams, FindAllParams } from './audit.repository';

@Injectable()
export class AuditService {
  constructor(private readonly repo: AuditRepository) {}

  async log(entry: LogEntryParams) {
    return this.repo.log(entry);
  }

  async findAll(params: FindAllParams) {
    return this.repo.findAll(params);
  }

  async findByResource(type: string, id: string) {
    return this.repo.findByResource(type, id);
  }
}
