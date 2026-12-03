import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('folders')
export class Folder {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty({ maxLength: 80 })
  @Index('IDX_folders_name', { unique: true })
  @Column({ type: 'varchar', length: 80 })
  name!: string;
}
