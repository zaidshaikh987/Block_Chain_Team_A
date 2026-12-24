import { Module } from '@nestjs/common';
import { AnchoringService } from './anchoring.service';

@Module({
  providers: [AnchoringService],
  exports: [AnchoringService],
})
export class AnchoringModule {}
