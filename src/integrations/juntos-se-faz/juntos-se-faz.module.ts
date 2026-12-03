import { Module } from '@nestjs/common';
import { JuntosSeFazClient } from './juntos-se-faz.client';

@Module({
  providers: [JuntosSeFazClient],
  exports: [JuntosSeFazClient],
})
export class JuntosSeFazModule {}
