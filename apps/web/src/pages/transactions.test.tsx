import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installApi, jsonResponse, listItem, page, renderApp } from '../test/harness';

const consumable = {
  ...listItem,
  id: 7,
  code: 'MEK-0001',
  name: 'Baut M8×30',
  kind: 'CONSUMABLE',
  minStock: '10.000',
  totalStock: '24.000',
  stockStatus: 'AMAN',
  category: { id: 1, name: 'Mekanik', codePrefix: 'MEK' },
  unit: { id: 1, name: 'pcs' },
  defaultLocation: { id: 3, code: 'RAK-C/L1', name: 'Lantai 1' },
};

const consumableDetail = {
  ...consumable,
  description: null,
  price: null,
  supplier: null,
  condition: 'BAIK',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  stocks: [{ locationId: 3, locationCode: 'RAK-C/L1', locationName: 'Lantai 1', quantity: '24.000' }],
};

const line = (over: Record<string, unknown> = {}) => ({
  id: 1,
  itemId: 7,
  itemCode: 'MEK-0001',
  itemName: 'Baut M8×30',
  unit: 'pcs',
  locationId: 3,
  locationCode: 'RAK-C/L1',
  locationName: 'Lantai 1',
  delta: '-24.000',
  balanceAfter: '216.000',
  note: null,
  ...over,
});

const trxEntry = (over: Record<string, unknown> = {}) => ({
  id: 981,
  trxNo: 'TRX-20261215-0007',
  type: 'OUT',
  occurredAt: '2026-12-15T07:30:00.000Z',
  createdAt: '2026-12-15T07:30:00.000Z',
  createdBy: { id: 2, name: 'Petugas Satu' },
  actor: { id: 5, name: 'Budi' },
  purpose: 'PROYEK',
  projectName: null,
  projectNote: 'Rak etalase klien B',
  source: null,
  referenceNo: null,
  note: null,
  reason: null,
  correctsId: null,
  correctedByCount: 0,
  lines: [line()],
  ...over,
});

const trxDetail = (over: Record<string, unknown> = {}) => ({
  ...trxEntry(),
  corrects: null,
  correctedBy: [],
  ...over,
});

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:uji');
  URL.revokeObjectURL = vi.fn();
});

describe('Scan QR', () => {
  const scanItem = (role: 'ADMIN' | 'PETUGAS' | 'ANGGOTA', actions: string[]) => ({
    '/scan/resolve': (url: URL) =>
      url.searchParams.get('code')?.toUpperCase().includes('MEK-0001')
        ? jsonResponse({ data: { type: 'ITEM', item: consumableDetail, allowedActions: actions } })
        : jsonResponse({ error: { code: 'NOT_FOUND', message: 'Kode tidak dikenal.' } }, 404),
    __role: () => jsonResponse({ role }),
  });

  it('menampilkan pesan bila kamera tidak tersedia dan tetap menyediakan input manual', async () => {
    installApi('PETUGAS');
    renderApp('/scan');
    expect(await screen.findByText(/kamera tidak tersedia/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/masukkan kode manual/i)).toBeInTheDocument();
  });

  it('kode manual menampilkan kartu barang dengan aksi cepat sesuai peran (SCAN-02)', async () => {
    installApi('PETUGAS', scanItem('PETUGAS', ['OUT', 'DETAIL', 'IN', 'MOVE']));
    renderApp('/scan');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/masukkan kode manual/i), 'itm:mek-0001');
    await user.click(screen.getByRole('button', { name: /^cari$/i }));

    expect(await screen.findByRole('heading', { name: 'Baut M8×30' })).toBeInTheDocument();
    expect(screen.getAllByText(/24 pcs/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /catat keluar/i })).toHaveAttribute('href', '/keluar?itemId=7');
    expect(screen.getByRole('link', { name: /catat masuk/i })).toHaveAttribute('href', '/masuk?itemId=7');
    expect(screen.getByRole('link', { name: /pindah lokasi/i })).toHaveAttribute('href', '/pindah?itemId=7');
    expect(screen.getByRole('link', { name: /^detail$/i })).toHaveAttribute('href', '/barang/7');
  });

  it('Anggota hanya mendapat aksi yang diizinkan server', async () => {
    installApi('ANGGOTA', scanItem('ANGGOTA', ['OUT', 'DETAIL']));
    renderApp('/scan');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/masukkan kode manual/i), 'MEK-0001');
    await user.click(screen.getByRole('button', { name: /^cari$/i }));

    expect(await screen.findByRole('link', { name: /catat keluar/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /catat masuk/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /pindah lokasi/i })).not.toBeInTheDocument();
  });

  it('kode tak dikenal: pesan jelas, dan tawaran tambah barang hanya untuk Petugas/Admin (SCAN-04)', async () => {
    installApi('PETUGAS', scanItem('PETUGAS', []));
    const first = renderApp('/scan');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/masukkan kode manual/i), 'XXX-9999');
    await user.click(screen.getByRole('button', { name: /^cari$/i }));
    expect(await screen.findByText(/kode "XXX-9999" tidak dikenal/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /tambah barang baru/i })).toBeInTheDocument();
    first.unmount();

    vi.restoreAllMocks();
    installApi('ANGGOTA', scanItem('ANGGOTA', []));
    renderApp('/scan');
    await user.type(await screen.findByLabelText(/masukkan kode manual/i), 'XXX-9999');
    await user.click(screen.getByRole('button', { name: /^cari$/i }));
    await screen.findByText(/kode "XXX-9999" tidak dikenal/i);
    expect(screen.queryByRole('link', { name: /tambah barang baru/i })).not.toBeInTheDocument();
  });
});

describe('Barang keluar', () => {
  it('Anggota mencatat atas nama sendiri (kolom pengambil terkunci)', async () => {
    installApi('ANGGOTA', { '/items/7': () => jsonResponse({ data: consumableDetail }) });
    renderApp('/keluar?itemId=7');
    const taker = await screen.findByLabelText(/^pengambil/i);
    expect(taker).toBeDisabled();
    expect(taker).toHaveValue('Pengguna Uji');
  });

  it('menolak jumlah melebihi stok dengan pesan "Stok hanya tersisa N" dan tidak mengirim apa pun', async () => {
    const calls = installApi('PETUGAS', { '/items/7': () => jsonResponse({ data: consumableDetail }) });
    renderApp('/keluar?itemId=7');
    const user = userEvent.setup();

    const qty = await screen.findByLabelText(/^jumlah \(pcs\)/i);
    await user.clear(qty);
    await user.type(qty, '30');

    expect(await screen.findByText(/stok hanya tersisa 24 pcs/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /catat keluar/i }));
    expect(await screen.findByText(/perbaiki baris barang/i)).toBeInTheDocument();
    expect(calls.some((u) => u.pathname.endsWith('/transactions/out'))).toBe(false);
  });

  it('alur scan → catat keluar: jumlah bawaan 1, keperluan bawaan harian, konfirmasi, lalu sukses dengan peringatan stok', async () => {
    let body: Record<string, unknown> | null = null;
    installApi('PETUGAS', {
      '/items/7': () => jsonResponse({ data: consumableDetail }),
      '/transactions/out': (_url, init) => {
        body = JSON.parse(String(init?.body));
        return jsonResponse(
          {
            data: {
              id: 9,
              trxNo: 'TRX-20261215-0008',
              type: 'OUT',
              occurredAt: '2026-12-15T07:30:00.000Z',
              lines: [{ itemId: 7, locationId: 3, delta: '-1.000', balanceAfter: '23.000' }],
              warnings: [{ code: 'BELOW_MIN_STOCK', itemId: 7, message: 'Stok Baut M8×30 tersisa 8 pcs, di bawah minimum (10).' }],
            },
          },
          201,
        );
      },
    });
    renderApp('/keluar?itemId=7');
    const user = userEvent.setup();

    // Lokasi satu-satunya terpilih otomatis; tombol aktif tanpa mengisi apa pun lagi.
    await waitFor(() => expect(screen.getByLabelText(/diambil dari lokasi/i)).toHaveValue('3'));
    await user.click(screen.getByRole('button', { name: /catat keluar/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/pemakaian harian/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /simpan transaksi/i }));

    expect(await screen.findByText('TRX-20261215-0008')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/di bawah minimum/i);
    expect(body).toMatchObject({
      purpose: 'HARIAN',
      lines: [{ itemId: 7, locationId: 3, quantity: '1' }],
    });
    expect(screen.getByRole('link', { name: /lihat di riwayat/i })).toHaveAttribute('href', '/riwayat?trx=9');
  });

  it('menampilkan galat dari server (stok berubah saat disimpan) tanpa menutup form', async () => {
    installApi('PETUGAS', {
      '/items/7': () => jsonResponse({ data: consumableDetail }),
      '/transactions/out': () =>
        jsonResponse({ error: { code: 'INSUFFICIENT_STOCK', message: 'Stok hanya tersisa 0 pcs untuk Baut M8×30.' } }, 422),
    });
    renderApp('/keluar?itemId=7');
    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByLabelText(/diambil dari lokasi/i)).toHaveValue('3'));
    await user.click(screen.getByRole('button', { name: /catat keluar/i }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /simpan transaksi/i }));
    expect(await screen.findByText(/stok hanya tersisa 0 pcs/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /catat keluar/i })).toBeInTheDocument();
  });

  it('alat tidak bisa dicatat di sini dan diarahkan ke Peminjaman', async () => {
    installApi('PETUGAS', {
      '/items/5': () => jsonResponse({ data: { ...consumableDetail, id: 5, kind: 'TOOL', name: 'Bor Tangan' } }),
    });
    renderApp('/keluar?itemId=5');
    expect(await screen.findByText(/alat pinjaman/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /buka peminjaman/i })).toBeInTheDocument();
  });
});

describe('Barang masuk', () => {
  it('menolak Anggota dengan halaman 403', async () => {
    installApi('ANGGOTA');
    renderApp('/masuk');
    expect(await screen.findByText(/403 — Akses Ditolak/i)).toBeInTheDocument();
  });

  it('mencari barang, memilih lokasi bawaan, meninjau ringkasan, lalu menyimpan multi-baris dalam satu permintaan', async () => {
    let body: Record<string, unknown> | null = null;
    installApi('PETUGAS', {
      '/items': (url) =>
        url.searchParams.get('q')
          ? jsonResponse(page([consumable]))
          : jsonResponse(page([consumable])),
      '/transactions/in': (_url, init) => {
        body = JSON.parse(String(init?.body));
        return jsonResponse(
          {
            data: {
              id: 11,
              trxNo: 'TRX-20261215-0010',
              type: 'IN',
              occurredAt: '2026-12-15T07:30:00.000Z',
              lines: [{ itemId: 7, locationId: 3, delta: '50.000', balanceAfter: '74.000' }],
              warnings: [],
            },
          },
          201,
        );
      },
    });
    renderApp('/masuk');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/tambah barang/i), 'baut');
    await user.click(await screen.findByRole('option', { name: /baut m8×30/i }, { timeout: 2000 }));

    const qty = await screen.findByLabelText(/^jumlah \(pcs\)/i);
    await user.clear(qty);
    await user.type(qty, '50');
    expect(screen.getByLabelText(/lokasi simpan/i)).toHaveValue('3');

    await user.click(screen.getByRole('button', { name: /tinjau dan simpan/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/\+50 pcs/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /simpan transaksi/i }));

    expect(await screen.findByText('TRX-20261215-0010')).toBeInTheDocument();
    expect(body).toMatchObject({
      source: 'PEMBELIAN',
      lines: [{ itemId: 7, locationId: 3, quantity: '50' }],
    });
  });

  it('tidak membuka ringkasan bila belum ada barang', async () => {
    installApi('PETUGAS');
    renderApp('/masuk');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /tinjau dan simpan/i }));
    expect(await screen.findByText(/tambahkan minimal satu barang/i)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Riwayat', () => {
  it('menampilkan log tanpa tombol ubah atau hapus, dengan penanda "Telah dikoreksi" (HIST-03, HIST-05)', async () => {
    installApi('ADMIN', {
      '/transactions': () => jsonResponse(page([trxEntry({ correctedByCount: 1 })])),
    });
    renderApp('/riwayat');
    expect((await screen.findAllByText('Baut M8×30')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Telah dikoreksi').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /hapus (transaksi|baris)|ubah transaksi|edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /hapus|edit/i })).not.toBeInTheDocument();
  });

  it('filter tersinkron ke URL dan dikirim ke API', async () => {
    const calls = installApi('PETUGAS', { '/transactions': () => jsonResponse(page([trxEntry()])) });
    renderApp('/riwayat?type=OUT&from=2026-12-01');
    const user = userEvent.setup();

    await waitFor(() => {
      const last = calls.filter((u) => u.pathname.endsWith('/transactions')).at(-1);
      expect(last?.searchParams.get('type')).toBe('OUT');
      expect(last?.searchParams.get('from')).toBe('2026-12-01');
    });
    expect(await screen.findByLabelText(/^jenis/i)).toHaveValue('OUT');
    await user.selectOptions(screen.getByLabelText(/^jenis/i), 'IN');
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('type=IN'));
  });

  it('Ekspor CSV hanya untuk Admin/Petugas; Anggota melihat catatan batasan', async () => {
    installApi('ANGGOTA', { '/transactions': () => jsonResponse(page([trxEntry()])) });
    const member = renderApp('/riwayat');
    await screen.findAllByText('Baut M8×30');
    expect(screen.queryByRole('button', { name: /ekspor csv/i })).not.toBeInTheDocument();
    expect(screen.getByText(/milik Anda/i)).toBeInTheDocument();
    member.unmount();

    vi.restoreAllMocks();
    installApi('PETUGAS', { '/transactions': () => jsonResponse(page([trxEntry()])) });
    renderApp('/riwayat');
    expect(await screen.findByRole('button', { name: /ekspor csv/i })).toBeInTheDocument();
  });

  it('keadaan kosong dan galat memuat memiliki pesan yang jelas', async () => {
    installApi('ADMIN', { '/transactions': () => jsonResponse(page([])) });
    const empty = renderApp('/riwayat');
    expect(await screen.findByText(/belum ada transaksi/i)).toBeInTheDocument();
    empty.unmount();

    vi.restoreAllMocks();
    installApi('ADMIN', {
      '/transactions': () => jsonResponse({ error: { code: 'INTERNAL', message: 'Gagal' } }, 500),
    });
    renderApp('/riwayat');
    expect(await screen.findByText(/riwayat gagal dimuat/i)).toBeInTheDocument();
  });

  describe('detail dan koreksi', () => {
    const handlers = (extra: Record<string, never> | Record<string, unknown> = {}) => ({
      '/transactions': () => jsonResponse(page([trxEntry()])),
      '/transactions/981': () => jsonResponse({ data: trxDetail() }),
      ...extra,
    });

    it('detail menampilkan baris, saldo, dan tombol Buat Koreksi hanya untuk Admin', async () => {
      installApi('ADMIN', handlers());
      const admin = renderApp('/riwayat?trx=981');
      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByText(/216/)).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: /buat koreksi/i })).toBeInTheDocument();
      admin.unmount();

      vi.restoreAllMocks();
      installApi('PETUGAS', handlers());
      renderApp('/riwayat?trx=981');
      const dialog2 = await screen.findByRole('dialog');
      await within(dialog2).findByText(/216/);
      expect(within(dialog2).queryByRole('button', { name: /buat koreksi/i })).not.toBeInTheDocument();
    });

    it('koreksi wajib beralasan dan selisih; lalu dikirim sebagai transaksi baru', async () => {
      let body: Record<string, unknown> | null = null;
      installApi(
        'ADMIN',
        handlers({
          '/transactions/981/correct': (_url: URL, init?: RequestInit) => {
            body = JSON.parse(String(init?.body));
            return jsonResponse(
              {
                data: {
                  id: 990,
                  trxNo: 'TRX-20261215-0011',
                  type: 'ADJUST',
                  occurredAt: '2026-12-15T08:00:00.000Z',
                  lines: [{ itemId: 7, locationId: 3, delta: '4.000', balanceAfter: '220.000' }],
                  warnings: [],
                },
              },
              201,
            );
          },
        }),
      );
      renderApp('/riwayat?trx=981');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: /buat koreksi/i }));
      await user.click(await screen.findByRole('button', { name: /simpan koreksi/i }));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(body).toBeNull();

      await user.type(screen.getByLabelText(/selisih koreksi \(pcs\)/i), '4');
      await user.type(screen.getByLabelText(/alasan koreksi/i), 'Salah input jumlah, seharusnya 20 bukan 24');
      await user.click(screen.getByRole('button', { name: /simpan koreksi/i }));

      await waitFor(() => expect(body).not.toBeNull());
      expect(body).toMatchObject({
        reason: 'Salah input jumlah, seharusnya 20 bukan 24',
        lines: [{ itemId: 7, locationId: 3, delta: '4' }],
      });
    });

    it('transaksi yang sudah dikoreksi menampilkan tautan ke koreksinya', async () => {
      installApi(
        'ADMIN',
        handlers({
          '/transactions/981': () =>
            jsonResponse({
              data: trxDetail({
                correctedBy: [{ id: 990, trxNo: 'TRX-20261215-0011', reason: 'Salah input jumlah', occurredAt: '2026-12-15T08:00:00.000Z' }],
              }),
            }),
        }),
      );
      renderApp('/riwayat?trx=981');
      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByText('Telah dikoreksi')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'TRX-20261215-0011' })).toBeInTheDocument();
    });
  });
});

describe('Timeline riwayat barang', () => {
  it('menampilkan saldo setelah tiap transaksi di halaman detail barang', async () => {
    installApi('PETUGAS', {
      '/items/7': () => jsonResponse({ data: consumableDetail }),
      '/items/7/history': () =>
        jsonResponse({
          data: [
            { lineId: 2, transactionId: 981, trxNo: 'TRX-20261215-0007', type: 'OUT', occurredAt: '2026-12-15T07:30:00.000Z', locationCode: 'RAK-C/L1', delta: '-24.000', balanceAfter: '216.000', actorName: 'Budi', purpose: 'PROYEK', reason: null },
            { lineId: 1, transactionId: 3, trxNo: 'TRX-20261201-0001', type: 'OPENING', occurredAt: '2026-12-01T00:00:00.000Z', locationCode: 'RAK-C/L1', delta: '240.000', balanceAfter: '240.000', actorName: 'Admin', purpose: null, reason: null },
          ],
          meta: { page: 1, pageSize: 10, total: 2, totalPages: 1 },
        }),
    });
    renderApp('/barang/7');
    expect(await screen.findByText('TRX-20261215-0007')).toBeInTheDocument();
    expect(screen.getByText('TRX-20261201-0001')).toBeInTheDocument();
    expect(screen.getByText('216')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /lihat riwayat lengkap/i })).toHaveAttribute('href', '/riwayat?itemId=7');
  });

  it('detail barang menawarkan aksi cepat Keluar/Masuk/Pindah sesuai peran', async () => {
    installApi('PETUGAS', {
      '/items/7': () => jsonResponse({ data: consumableDetail }),
      '/items/7/history': () => jsonResponse({ data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 } }),
    });
    const petugas = renderApp('/barang/7');
    expect(await screen.findByRole('link', { name: /catat keluar/i })).toHaveAttribute('href', '/keluar?itemId=7');
    expect(screen.getByRole('link', { name: /catat masuk/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^pindah$/i })).toBeInTheDocument();
    petugas.unmount();

    vi.restoreAllMocks();
    installApi('ANGGOTA', {
      '/items/7': () => jsonResponse({ data: consumableDetail }),
      '/items/7/history': () => jsonResponse({ data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 } }),
    });
    renderApp('/barang/7');
    expect(await screen.findByRole('link', { name: /catat keluar/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /catat masuk/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^pindah$/i })).not.toBeInTheDocument();
  });
});
