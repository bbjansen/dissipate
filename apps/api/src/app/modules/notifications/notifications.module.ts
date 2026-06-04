import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserSubscription } from '@dissipate/persistence/database/entities/user-subscription.entity';
import { PushNotificationLog } from '@dissipate/persistence/database/entities/push-notification-log.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';

@Module({
  imports: [TypeOrmModule.forFeature([UserSubscription, PushNotificationLog])],
  controllers: [NotificationsController],
  providers: [NotificationsRepository],
  exports: [NotificationsRepository],
})
export class NotificationsModule {}
