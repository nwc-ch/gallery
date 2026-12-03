import {
  Body,
  Controller,
  Get,
  Post,
  Res,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { SessionGuard } from '../auth/session.guard.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { SameOriginGuard } from '../auth/same-origin.guard.js';
import { Folder } from './folder.entity.js';
import { CreateFolderDto } from './folder.dto.js';
import { FoldersService } from './folders.service.js';

@ApiTags('Folders')
@ApiCookieAuth()
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@UseGuards(SessionGuard, AdminGuard)
@Controller('folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  @ApiOperation({ summary: 'Ordner auflisten (nur Admin)' })
  @ApiOkResponse({ type: Folder, isArray: true })
  list(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'no-store');
    return this.folders.list();
  }

  @Post()
  @UseGuards(SameOriginGuard)
  @ApiOperation({ summary: 'Ordner anlegen (nur Admin)' })
  @ApiCreatedResponse({ type: Folder })
  @ApiBadRequestResponse()
  @ApiConflictResponse()
  create(
    @Body(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    body: CreateFolderDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    return this.folders.create(body.name);
  }
}
