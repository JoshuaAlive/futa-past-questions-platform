import { Module } from '@nestjs/common';
import { ClassRepService } from './class-rep.service';
import { ClassRepController } from './class-rep.controller';

@Module({
  controllers: [ClassRepController],
  providers: [ClassRepService],
  exports: [ClassRepService],
})
export class ClassRepModule {}
