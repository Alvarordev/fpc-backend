import { Module, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installAmbientTransactions } from './ambient-transaction';

@Module({})
export class AmbientTransactionModule implements OnModuleInit {
  constructor(private readonly dataSource: DataSource) {}

  onModuleInit(): void {
    installAmbientTransactions(this.dataSource);
  }
}
