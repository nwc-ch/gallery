import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Folder } from './folder.entity.js';
import { Gallery } from './gallery.entity.js';

@Injectable()
export class FoldersService {
  constructor(
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
    @InjectRepository(Gallery) private readonly galleries: Repository<Gallery>,
  ) {}

  list(): Promise<Folder[]> {
    return this.folders.find({ order: { name: 'ASC', id: 'ASC' } });
  }

  async create(name: string): Promise<Folder> {
    try {
      return await this.folders.save(this.folders.create({ name }));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY'
      ) {
        throw new ConflictException(
          'Ein Ordner mit diesem Namen existiert bereits.',
        );
      }
      throw error;
    }
  }

  async move(id: string, folderId: string | null): Promise<Gallery> {
    return this.galleries.manager.transaction(async (manager) => {
      const galleries = manager.getRepository(Gallery);
      const gallery = await galleries.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!gallery) throw new NotFoundException('Album nicht gefunden.');
      const folder =
        folderId === null
          ? null
          : await manager.getRepository(Folder).findOneBy({ id: folderId });
      if (folderId !== null && !folder)
        throw new NotFoundException('Ordner nicht gefunden.');
      await galleries.update({ id }, { folderId });
      return galleries.findOneOrFail({
        where: { id },
        relations: { categories: true, folder: true },
      });
    });
  }
}
