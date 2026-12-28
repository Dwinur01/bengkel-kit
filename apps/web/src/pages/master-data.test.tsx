import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installApi, itemDetail, jsonResponse, page, renderApp } from '../test/harness';

const itemCalls = (calls: URL[]) => calls.filter((u) => u.pathname.endsWith('/items'));

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:uji');
  URL.revokeObjectURL = vi.fn();
});

describe('Daftar barang', () => {
  it('membaca filter dari URL dan menyinkronkan perubahan filter dan pencarian ke URL', async () => {
    const calls = installApi('ADMIN');
    renderApp('/barang?stockStatus=MENIPIS&page=2');
    const user = userEvent.setup();

    await waitFor(() => {
      const last = itemCalls(calls).at(-1);
      expect(last?.searchParams.get('stockStatus')).toBe('MENIPIS');
      expect(last?.searchParams.get('page')).toBe('2');
    });
    expect(await screen.findByLabelText(/status stok/i)).toHaveValue('MENIPIS');

    await user.selectOptions(screen.getByLabelText(/status stok/i), 'HABIS');
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('/barang?stockStatus=HABIS'));
    expect(screen.getByTestId('url')).not.toHaveTextContent('page=');

    await user.type(screen.getByLabelText(/cari barang/i), 'bor');
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('q=bor'), { timeout: 2000 });
    await waitFor(() => expect(itemCalls(calls).at(-1)?.searchParams.get('q')).toBe('bor'));
  });

  it('menampilkan barang dan tautan ke detail', async () => {
    installApi('ANGGOTA');
    renderApp('/barang');
    expect((await screen.findAllByText('Bor Tangan')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('ALT-0003').length).toBeGreaterThan(0);
  });

  it('menyembunyikan tombol tambah untuk Anggota dan menampilkannya untuk Petugas', async () => {
    installApi('ANGGOTA');
    const first = renderApp('/barang');
    await screen.findAllByText('Bor Tangan');
    expect(screen.queryByRole('link', { name: /tambah barang/i })).not.toBeInTheDocument();
    first.unmount();

    vi.restoreAllMocks();
    installApi('PETUGAS');
    renderApp('/barang');
    expect(await screen.findByRole('link', { name: /tambah barang/i })).toBeInTheDocument();
  });

  it('menampilkan keadaan kosong dengan ajakan menghapus filter', async () => {
    installApi('ADMIN', { '/items': () => jsonResponse(page([])) });
    renderApp('/barang?q=tidakada');
    expect(await screen.findByText(/tidak ada barang yang cocok/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /hapus (semua )?filter/i }).length).toBeGreaterThan(0);
  });
});

describe('Form barang', () => {
  it('form tambah memiliki kolom stok awal', async () => {
    installApi('PETUGAS');
    renderApp('/barang/baru');
    expect(await screen.findByLabelText(/^nama barang/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/stok awal/i)).toBeInTheDocument();
  });

  it('form ubah tidak memiliki kolom stok (ITEM-05) dan memuat data barang', async () => {
    installApi('ADMIN', { '/items/5': () => jsonResponse({ data: itemDetail }) });
    renderApp('/barang/5/edit');
    expect(await screen.findByLabelText(/^nama barang/i)).toHaveValue('Bor Tangan');
    expect(screen.queryByLabelText(/stok awal/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^jumlah stok|^stok$/i)).not.toBeInTheDocument();
    expect(screen.getByText(/jumlah stok tidak dapat diubah/i)).toBeInTheDocument();
  });

  it('memeriksa ketersediaan kode secara langsung', async () => {
    const taken = new Set(['ELK-0012']);
    const calls = installApi('PETUGAS', {
      '/items/check-code': (url) =>
        jsonResponse({ data: { available: !taken.has(url.searchParams.get('code') ?? '') } }),
    });
    renderApp('/barang/baru');
    const user = userEvent.setup();
    const codeInput = await screen.findByLabelText(/kode barang/i);

    await user.type(codeInput, 'elk-0012');
    expect(await screen.findByText(/kode sudah dipakai barang lain/i, undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(calls.some((u) => u.pathname.endsWith('/check-code') && u.searchParams.get('code') === 'ELK-0012')).toBe(true);

    await user.clear(codeInput);
    await user.type(codeInput, 'elk-0099');
    expect(await screen.findByText(/kode tersedia/i, undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it('menolak kirim bila kolom wajib kosong dan tidak memanggil API simpan', async () => {
    installApi('PETUGAS');
    renderApp('/barang/baru');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /simpan barang/i }));
    expect(await screen.findAllByText(/wajib diisi|minimal 2 karakter/i)).not.toHaveLength(0);
    const saves = vi
      .mocked(globalThis.fetch)
      .mock.calls.filter(([url, init]) => init?.method === 'POST' && String(url).endsWith('/items'));
    expect(saves).toHaveLength(0);
  });
});

describe('Pengaturan', () => {
  it('menolak Petugas dengan halaman 403', async () => {
    installApi('PETUGAS');
    renderApp('/pengaturan');
    expect(await screen.findByText(/403 — Akses Ditolak/i)).toBeInTheDocument();
  });

  it('Admin melihat tab dan daftar kategori; tab yang belum ada menampilkan "Segera hadir"', async () => {
    installApi('ADMIN');
    renderApp('/pengaturan');
    const user = userEvent.setup();
    expect(await screen.findByText('Alat Tangan')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Satuan' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Proyek' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Label QR' }));
    expect(screen.getByText('Segera hadir')).toBeInTheDocument();
  });
});

describe('Lokasi', () => {
  it('menampilkan pesan jelas saat lokasi tidak bisa dinonaktifkan (LOCATION_NOT_EMPTY)', async () => {
    const node = {
      id: 3,
      code: 'RAK-C',
      name: 'Rak C',
      parentId: null,
      note: null,
      capacity: null,
      isActive: true,
      itemCount: 1,
      children: [],
    };
    installApi('ADMIN', {
      '/locations': () => jsonResponse({ data: [node] }),
      '/locations/3': () =>
        jsonResponse({
          data: {
            ...node,
            parent: null,
            children: [],
            contents: [{ itemId: 5, itemCode: 'ALT-0003', itemName: 'Bor Tangan', unit: 'pcs', quantity: '1.000' }],
          },
        }),
      '/locations/3/qr': () => new Response(new Blob(['png'], { type: 'image/png' }), { status: 200 }),
      '/locations/3/deactivate': () =>
        jsonResponse(
          { error: { code: 'LOCATION_NOT_EMPTY', message: 'Lokasi RAK-C masih berisi 1 jenis barang.' } },
          409,
        ),
    });
    renderApp('/lokasi');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /rak c/i }));
    expect(await screen.findByText('Bor Tangan')).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: /^nonaktifkan$/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^nonaktifkan$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/masih berisi 1 jenis barang/i);
  });
});
