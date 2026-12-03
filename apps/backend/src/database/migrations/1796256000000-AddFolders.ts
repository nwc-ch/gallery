import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFolders1796256000000 implements MigrationInterface {
  name = 'AddFolders1796256000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `folders` (`id` uuid NOT NULL, `name` varchar(80) NOT NULL, UNIQUE INDEX `IDX_folders_name` (`name`), PRIMARY KEY (`id`)) ENGINE=InnoDB',
    );
    await queryRunner.query('ALTER TABLE `galleries` ADD `folderId` uuid NULL');
    await queryRunner.query(
      'ALTER TABLE `galleries` ADD CONSTRAINT `FK_galleries_folder` FOREIGN KEY (`folderId`) REFERENCES `folders`(`id`) ON DELETE SET NULL ON UPDATE NO ACTION',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `galleries` DROP FOREIGN KEY `FK_galleries_folder`',
    );
    await queryRunner.query('ALTER TABLE `galleries` DROP COLUMN `folderId`');
    await queryRunner.query('DROP TABLE `folders`');
  }
}
