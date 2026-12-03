import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { GalleriesService, Gallery, Folder } from './galleries.service';

@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly galleryApi = inject(GalleriesService);
  protected readonly galleries = signal<Gallery[]>([]);
  protected readonly folders = signal<Folder[]>([]);
  protected readonly selectedFolder = signal('all');
  protected readonly folderFormOpen = signal(false);
  protected readonly folderSaving = signal(false);
  protected readonly folderError = signal('');
  protected readonly moving = signal<string | null>(null);
  protected folderName = '';
  protected readonly availableFolders = computed(() => {
    const folders = new Map(this.folders().map((folder) => [folder.id, folder]));
    for (const gallery of this.galleries()) {
      if (gallery.folder) folders.set(gallery.folder.id, gallery.folder);
    }
    return [...folders.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly success = signal('');
  private readonly filterStorageKey = 'gallery.album-title-filter';
  private readonly categoryFilterStorageKey = 'gallery.album-category-filter';
  protected readonly filter = signal(this.readFilter());
  protected readonly categoryFilter = signal(this.readFilter(this.categoryFilterStorageKey));
  protected readonly availableCategories = computed(() => {
    const categories = new Map(
      this.galleries().flatMap((gallery) =>
        (gallery.categories ?? []).map((category) => [category.id, category] as const),
      ),
    );
    return [...categories.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });
  protected readonly filteredGalleries = computed(() => {
    const query = this.filter().trim().toLocaleLowerCase('de');
    return this.galleries().filter(
      (gallery) =>
        (this.selectedFolder() === 'all' || (gallery.folderId ?? '') === this.selectedFolder()) &&
        gallery.title.toLocaleLowerCase('de').includes(query) &&
        (!this.categoryFilter() ||
          gallery.categories?.some((category) => category.id === this.categoryFilter())),
    );
  });
  protected readonly createError = signal('');
  private readonly createDialog = viewChild<ElementRef<HTMLDialogElement>>('createDialog');
  private previousOverflow = '';
  private dialogOpen = false;
  protected title = '';

  private readFilter(key = this.filterStorageKey): string {
    try {
      return localStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  }

  protected updateFilter(value: string): void {
    this.filter.set(value);
    try {
      if (value.trim()) localStorage.setItem(this.filterStorageKey, value);
      else localStorage.removeItem(this.filterStorageKey);
    } catch {
      // Filtering still works when browser storage is unavailable.
    }
  }

  protected updateCategoryFilter(value: string): void {
    this.categoryFilter.set(value);
    try {
      if (value) localStorage.setItem(this.categoryFilterStorageKey, value);
      else localStorage.removeItem(this.categoryFilterStorageKey);
    } catch {
      // Filtering also works without browser storage.
    }
  }

  protected openCreate(): void {
    const dialog = this.createDialog()?.nativeElement;
    if (!dialog || this.dialogOpen) return;
    this.title = '';
    this.createError.set('');
    this.success.set('');
    this.previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.dialogOpen = true;
    dialog.showModal();
  }

  protected closeCreate(event?: Event): void {
    event?.preventDefault();
    if (!this.saving()) this.dismissCreate();
  }

  private dismissCreate(): void {
    this.createDialog()?.nativeElement.close();
    if (this.dialogOpen) document.body.style.overflow = this.previousOverflow;
    this.dialogOpen = false;
  }

  ngOnDestroy(): void {
    this.dismissCreate();
  }

  async ngOnInit(): Promise<void> {
    try {
      this.galleries.set(this.sortGalleries(await this.galleryApi.list()));
      if (this.auth.user()?.role === 'admin') {
        this.folders.set(await this.galleryApi.folders());
      }
      if (
        this.categoryFilter() &&
        !this.availableCategories().some((category) => category.id === this.categoryFilter())
      ) {
        this.updateCategoryFilter('');
      }
    } catch (error) {
      await this.handleError(
        error,
        'Die Galerien konnten nicht geladen werden. Bitte lade die Seite erneut.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected async createGallery(): Promise<void> {
    const title = this.title.trim();
    if (this.saving() || !title || title.length > 160) return;
    this.saving.set(true);
    this.createError.set('');
    this.success.set('');
    try {
      const gallery = await this.galleryApi.create(title);
      this.galleries.update((items) => this.sortGalleries([...items, gallery]));
      this.title = '';
      this.success.set('Die Galerie wurde angelegt.');
      this.dismissCreate();
    } catch (error) {
      const message = 'Die Galerie konnte nicht angelegt werden. Bitte versuche es erneut.';
      this.createError.set(message);
      if (error instanceof HttpErrorResponse && [401, 403].includes(error.status)) {
        this.dismissCreate();
        await this.handleError(error, message);
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async createFolder(): Promise<void> {
    const name = this.folderName.trim();
    if (this.folderSaving() || !name || name.length > 80) return;
    this.folderSaving.set(true);
    this.folderError.set('');
    this.success.set('');
    try {
      const folder = await this.galleryApi.createFolder(name);
      this.folders.update((folders) => [...folders, folder]);
      this.folderName = '';
      this.folderFormOpen.set(false);
      this.success.set('Der Ordner wurde angelegt.');
    } catch (error) {
      this.folderError.set(
        error instanceof HttpErrorResponse && error.status === 409
          ? 'Ein Ordner mit diesem Namen existiert bereits.'
          : 'Der Ordner konnte nicht angelegt werden. Bitte versuche es erneut.',
      );
      if (error instanceof HttpErrorResponse && [401, 403].includes(error.status)) {
        await this.handleError(error, this.folderError());
      }
    } finally {
      this.folderSaving.set(false);
    }
  }

  protected async moveGallery(
    gallery: Gallery,
    value: string,
    select: HTMLSelectElement,
  ): Promise<void> {
    if (this.moving() || (gallery.folderId ?? '') === value) return;
    this.moving.set(gallery.id);
    this.error.set('');
    this.success.set('');
    try {
      const updated = await this.galleryApi.move(gallery.id, value || null);
      this.galleries.update((items) =>
        items.map((item) => (item.id === gallery.id ? updated : item)),
      );
      this.success.set('Das Album wurde verschoben.');
    } catch (error) {
      await this.handleError(
        error,
        'Das Album konnte nicht verschoben werden. Bitte versuche es erneut.',
      );
    } finally {
      this.moving.set(null);
      select.value = this.galleries().find((item) => item.id === gallery.id)?.folderId ?? '';
    }
  }

  private sortGalleries(items: Gallery[]): Gallery[] {
    return [...items].sort(
      (a, b) =>
        b.title.localeCompare(a.title, 'de', { sensitivity: 'base', numeric: true }) ||
        b.id.localeCompare(a.id),
    );
  }

  private async handleError(error: unknown, message: string): Promise<void> {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.auth.user.set(null);
      await this.router.navigateByUrl('/login');
      return;
    }
    if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set('Dir fehlt die Admin-Berechtigung zum Anlegen von Galerien.');
      try {
        await this.auth.loadUser();
      } catch {
        /* Keep the error visible if reloading fails. */
      }
      return;
    }
    this.error.set(message);
  }

  protected async logout(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/login');
    } catch {
      this.error.set('Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.');
    } finally {
      this.busy.set(false);
    }
  }
}
