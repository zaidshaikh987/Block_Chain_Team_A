import { Global, Module } from '@nestjs/common';
import { ANCHOR_TRANSPORT, AnchorTransportFactory } from '../anchoring/anchor-transport';
import { AppConfigService } from '../../config/app-config.service';
import { LedgerController } from './ledger.controller';
import { LedgerService } from './ledger.service';

@Global()
@Module({
  controllers: [LedgerController],
  providers: [
    AnchorTransportFactory,
    {
      provide: ANCHOR_TRANSPORT,
      useFactory: (factory: AnchorTransportFactory, config: AppConfigService) =>
        factory.create(config),
      inject: [AnchorTransportFactory, AppConfigService],
    },
    LedgerService,
  ],
  exports: [LedgerService, ANCHOR_TRANSPORT],
})
export class LedgerModule {}
