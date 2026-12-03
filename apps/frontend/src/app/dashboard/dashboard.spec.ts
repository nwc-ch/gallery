import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AuthService, AuthUser } from '../auth/auth.service';
import { GalleriesService } from './galleries.service';
import { Dashboard } from './dashboard';

describe('Dashboard galleries', () => {
  const user = signal<AuthUser | null>(null);
  const galleries = {
    list: vi.fn(),
    create: vi.fn(),
    folders: vi.fn(),
    createFolder: vi.fn(),
    move: vi.fn(),
  };

  beforeEach(() => {
    localStorage.removeItem('gallery.album-title-filter');
    localStorage.removeItem('gallery.album-category-filter');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.removeAttribute('open');
      },
    });
    user.set({ id: 'google-id', email: 'test@example.invalid', name: 'Test User', role: 'user' });
    galleries.list.mockReset().mockResolvedValue([]);
    galleries.create.mockReset();
    galleries.folders.mockReset().mockResolvedValue([]);
    galleries.createFolder.mockReset();
    galleries.move.mockReset();
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user } },
        { provide: GalleriesService, useValue: galleries },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('gallery.album-title-filter');
    localStorage.removeItem('gallery.album-category-filter');
  });

  async function render() {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('creates folders and moves albums into and out of them', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    const folder = { id: 'folder-id', name: 'Ferien' };
    const album = { id: 'album-id', title: 'Sommer', folderId: null };
    galleries.list.mockResolvedValue([album]);
    galleries.createFolder.mockResolvedValue(folder);
    const fixture = await render();
    fixture.nativeElement.querySelector('.add-folder').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('#folder-name');
    input.value = '  Ferien  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('#create-folder')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(galleries.createFolder).toHaveBeenCalledExactlyOnceWith('Ferien');
    const select = fixture.nativeElement.querySelector('.album-folder select');
    galleries.move.mockResolvedValue({ ...album, folderId: folder.id, folder });
    select.value = folder.id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(galleries.move).toHaveBeenLastCalledWith(album.id, folder.id);
    const buttons = [
      ...fixture.nativeElement.querySelectorAll('.folder-navigation button'),
    ] as HTMLButtonElement[];
    buttons.find((button) => button.textContent?.includes('Ohne Ordner'))!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.gallery-card')).toBeNull();
    buttons.find((button) => button.textContent?.includes('Ferien'))!.click();
    fixture.detectChanges();
    galleries.move.mockResolvedValue(album);
    const movedSelect = fixture.nativeElement.querySelector('.album-folder select');
    movedSelect.value = '';
    movedSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(galleries.move).toHaveBeenLastCalledWith(album.id, null);
    expect(fixture.nativeElement.querySelector('.gallery-card')).toBeNull();
  });

  it('restores the folder selection when moving fails', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    galleries.list.mockResolvedValue([{ id: 'album', title: 'Sommer', folderId: null }]);
    galleries.folders.mockResolvedValue([{ id: 'folder', name: 'Ferien' }]);
    galleries.move.mockRejectedValue(new Error('offline'));
    const fixture = await render();
    const select = fixture.nativeElement.querySelector('.album-folder select');
    select.value = 'folder';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'nicht verschoben',
    );
  });

  it('shows viewers only folders attached to their visible albums', async () => {
    galleries.list.mockResolvedValue([
      {
        id: 'album',
        title: 'Sommer',
        folderId: 'folder',
        folder: { id: 'folder', name: 'Ferien' },
      },
    ]);
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('.folder-navigation').textContent).toContain(
      'Ferien',
    );
    expect(galleries.folders).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.album-folder')).toBeNull();
  });

  it('shows no creation form to a regular user', async () => {
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.add-album')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Noch keine Galerien');
  });

  it('shows the stored album cover crop using the preview image', async () => {
    galleries.list.mockResolvedValue([
      {
        id: 'album-id',
        title: 'Album',
        coverImageId: 'image-id',
        coverCrop: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
      },
    ]);
    const fixture = await render();
    const cover = fixture.nativeElement.querySelector('.album-cover img') as HTMLImageElement;
    expect(cover.getAttribute('src')).toBe('/api/galleries/album-id/images/image-id/preview');
    expect(cover.style.width).toBe('200%');
    expect(cover.style.left).toBe('-50%');
    expect(cover.style.top).toBe('-50%');
  });

  it('sorts album titles in descending order regardless of creation date', async () => {
    galleries.list.mockResolvedValue([
      { id: 'older', title: '2014.01', createdAt: '2026-03-01T00:00:00.000Z' },
      { id: 'newer', title: '2015.02', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'middle', title: '2015.01', createdAt: '2026-02-01T00:00:00.000Z' },
    ]);
    const fixture = await render();
    const titles = Array.from(
      fixture.nativeElement.querySelectorAll('.gallery-card h3'),
      (element: any) => element.textContent.trim(),
    );
    expect(titles).toEqual(['2015.02', '2015.01', '2014.01']);
  });

  it('inserts a new gallery in descending title order for an admin', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    galleries.list.mockResolvedValue([
      { id: 'winter', title: 'Winter', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'fruehling', title: 'Frühling', createdAt: '2026-02-01T00:00:00.000Z' },
    ]);
    galleries.create.mockResolvedValue({
      id: 'gallery-id',
      title: 'Sommer',
      createdById: 'google-id',
      createdAt: '2026-03-01T00:00:00.000Z',
    });
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('dialog').open).toBe(false);
    fixture.nativeElement.querySelector('.add-album').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog').open).toBe(true);
    const input = fixture.nativeElement.querySelector('#gallery-title') as HTMLInputElement;
    input.value = '  Sommer  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(galleries.create).toHaveBeenCalledExactlyOnceWith('Sommer');
    const titles = Array.from(
      fixture.nativeElement.querySelectorAll('.gallery-card h3'),
      (element: any) => element.textContent.trim(),
    );
    expect(titles).toEqual(['Winter', 'Sommer', 'Frühling']);
    expect(input.value).toBe('');
    expect(fixture.nativeElement.querySelector('dialog').open).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain(
      'angelegt',
    );
  });

  it('disables submission for an empty title', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    expect(galleries.create).not.toHaveBeenCalled();
  });

  it('filters titles without case sensitivity and restores albums when cleared', async () => {
    galleries.list.mockResolvedValue([
      { id: 'winter', title: 'Winter in Zürich' },
      { id: 'sommer', title: 'Sommer' },
    ]);
    const fixture = await render();
    const input = fixture.nativeElement.querySelector('#album-filter') as HTMLInputElement;
    const filter = async (query: string) => {
      input.value = query;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await filter('  ZÜRICH  ');
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.gallery-card').textContent).toContain('Winter');
    await filter('Unbekannt');
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain(
      'Keine Alben für diesen Ordner oder diese Filter gefunden.',
    );
    await filter('');
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(2);
    expect(galleries.list).toHaveBeenCalledTimes(1);
  });

  it('remembers the filter when returning to the album overview', async () => {
    galleries.list.mockResolvedValue([
      { id: 'winter', title: 'Winter' },
      { id: 'sommer', title: 'Sommer' },
    ]);
    const first = await render();
    const input = first.nativeElement.querySelector('#album-filter') as HTMLInputElement;
    input.value = 'Winter';
    input.dispatchEvent(new Event('input'));
    await first.whenStable();
    expect(localStorage.getItem('gallery.album-title-filter')).toBe('Winter');
    first.destroy();
    const second = await render();
    expect(second.nativeElement.querySelector('#album-filter').value).toBe('Winter');
    expect(second.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(1);
    expect(second.nativeElement.querySelector('.gallery-card').textContent).toContain('Winter');
    const restoredInput = second.nativeElement.querySelector('#album-filter') as HTMLInputElement;
    restoredInput.value = '';
    restoredInput.dispatchEvent(new Event('input'));
    await second.whenStable();
    expect(localStorage.getItem('gallery.album-title-filter')).toBeNull();
    second.destroy();
    const third = await render();
    expect(third.nativeElement.querySelector('#album-filter').value).toBe('');
    expect(third.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(2);
  });

  it('restores a filter already saved in browser storage', async () => {
    localStorage.setItem('gallery.album-title-filter', '2015.02');
    galleries.list.mockResolvedValue([
      { id: 'older', title: '2014.01' },
      { id: 'newer', title: '2015.02' },
    ]);
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('#album-filter').value).toBe('2015.02');
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.gallery-card').textContent).toContain('2015.02');
  });

  it('keeps the active filter after creating an album', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    localStorage.setItem('gallery.album-title-filter', 'Winter');
    galleries.create.mockResolvedValue({ id: 'new', title: 'Sommer', createdAt: '' });
    const fixture = await render();
    fixture.nativeElement.querySelector('.add-album').click();
    const title = fixture.nativeElement.querySelector('#gallery-title') as HTMLInputElement;
    title.value = 'Sommer';
    title.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(galleries.create).toHaveBeenCalledWith('Sommer');
    expect(fixture.nativeElement.querySelector('#album-filter').value).toBe('Winter');
    expect(localStorage.getItem('gallery.album-title-filter')).toBe('Winter');
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(0);
  });

  it('allows filtering even if browser storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    galleries.list.mockResolvedValue([{ id: 'winter', title: 'Winter' }]);
    const fixture = await render();
    const input = fixture.nativeElement.querySelector('#album-filter') as HTMLInputElement;
    input.value = 'Sommer';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain(
      'Keine Alben für diesen Ordner oder diese Filter gefunden.',
    );
  });

  it('offers only categories used by visible albums and combines category and title filters', async () => {
    const travel = { id: 'travel', name: 'Reisen' };
    const family = { id: 'family', name: 'Familie' };
    galleries.list.mockResolvedValue([
      { id: 'one', title: '2015.02 Berge', categories: [travel, family] },
      { id: 'two', title: '2014.01 Strand', categories: [travel] },
      { id: 'three', title: '2015.01 Familie', categories: [family] },
      { id: 'four', title: 'Ohne Kategorie', categories: [] },
    ]);
    const fixture = await render();
    const select = fixture.nativeElement.querySelector('#category-filter') as HTMLSelectElement;
    expect(Array.from(select.options, (option) => option.textContent?.trim())).toEqual([
      'Alle Kategorien',
      'Familie',
      'Reisen',
    ]);
    select.value = 'travel';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(2);
    expect(localStorage.getItem('gallery.album-category-filter')).toBe('travel');
    const title = fixture.nativeElement.querySelector('#album-filter') as HTMLInputElement;
    title.value = '2015';
    title.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.gallery-card').textContent).toContain(
      '2015.02 Berge',
    );
    fixture.destroy();
    const restored = await render();
    expect(restored.nativeElement.querySelector('#category-filter').value).toBe('travel');
    expect(restored.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(1);
    const restoredSelect = restored.nativeElement.querySelector(
      '#category-filter',
    ) as HTMLSelectElement;
    restoredSelect.value = '';
    restoredSelect.dispatchEvent(new Event('change'));
    await restored.whenStable();
    restored.detectChanges();
    expect(restored.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(2);
    expect(localStorage.getItem('gallery.album-category-filter')).toBeNull();
  });

  it('discards a stored category that is no longer used by visible albums', async () => {
    localStorage.setItem('gallery.album-category-filter', 'hidden-category');
    galleries.list.mockResolvedValue([{ id: 'one', title: 'Sichtbar', categories: [] }]);
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('#category-filter').value).toBe('');
    expect(fixture.nativeElement.querySelectorAll('#category-filter option')).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('.gallery-card')).toHaveLength(1);
    expect(localStorage.getItem('gallery.album-category-filter')).toBeNull();
  });

  it('closes the create dialog with close button or Escape without saving', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    const fixture = await render();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    fixture.nativeElement.querySelector('.add-album').click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    fixture.nativeElement.querySelector('.close-dialog').click();
    expect(dialog.open).toBe(false);
    fixture.nativeElement.querySelector('.add-album').click();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.open).toBe(false);
    expect(galleries.create).not.toHaveBeenCalled();
  });

  it('keeps the create dialog and title open after a failed request', async () => {
    user.update((value) => ({ ...value!, role: 'admin' }));
    galleries.create.mockRejectedValue(new Error('offline'));
    const fixture = await render();
    fixture.nativeElement.querySelector('.add-album').click();
    const input = fixture.nativeElement.querySelector('#gallery-title') as HTMLInputElement;
    input.value = 'Sommer';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog').open).toBe(true);
    expect(input.value).toBe('Sommer');
    expect(fixture.nativeElement.querySelector('dialog [role="alert"]').textContent).toContain(
      'erneut',
    );
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(false);
  });
});
