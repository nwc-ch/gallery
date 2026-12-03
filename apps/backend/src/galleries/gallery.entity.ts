import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  ManyToMany,
  JoinTable,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../users/user.entity.js';
import { GalleryImage } from './gallery-image.entity.js';
import { CoverCropDto } from './gallery-cover.dto.js';
import { Category } from './category.entity.js';
import { Folder } from './folder.entity.js';

@Entity('galleries')
export class Gallery {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty({ maxLength: 160 })
  @Column({ type: 'varchar', length: 160 })
  title!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @Column({ type: 'uuid', nullable: true })
  folderId!: string | null;

  @ApiProperty({ type: () => Folder, nullable: true })
  @ManyToOne(() => Folder, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'folderId',
    foreignKeyConstraintName: 'FK_galleries_folder',
  })
  folder!: Relation<Folder> | null;

  @ApiProperty({ type: () => Category, isArray: true })
  @ManyToMany(() => Category)
  @JoinTable({
    name: 'gallery_categories',
    joinColumn: { name: 'galleryId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'categoryId', referencedColumnName: 'id' },
  })
  categories!: Relation<Category[]>;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @Column({ type: 'uuid', nullable: true })
  coverImageId!: string | null;

  @ApiProperty({ type: CoverCropDto, nullable: true })
  @Column({ type: 'json', nullable: true })
  coverCrop!: CoverCropDto | null;

  @ApiHideProperty()
  @ManyToOne(() => GalleryImage, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'coverImageId' })
  coverImage!: Relation<GalleryImage>;

  @ApiProperty()
  @Column({ type: 'varchar', length: 255 })
  createdById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdById' })
  createdBy!: Relation<User>;

  @ApiProperty({ type: String, format: 'date-time' })
  @CreateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt!: Date;
}
