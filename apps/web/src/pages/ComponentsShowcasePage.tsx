import { useState } from 'react';
import { Moon, Plus, Sun, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusBadge,
  useToast,
} from '../components/ui';
import { useTheme } from '../hooks/useTheme';

export function ComponentsShowcasePage() {
  const { resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-outline pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Pustaka Komponen BengkelKit</h1>
          <p className="text-sm text-foreground-muted">
            Halaman internal development (`/_komponen`) untuk menguji mode terang dan gelap.
          </p>
        </div>
        <Button
          variant="secondary"
          leftIcon={resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          {resolvedTheme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
        </Button>
      </div>

      {/* Button */}
      <Card>
        <CardHeader>
          <CardTitle>Button</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />}>
            Primer
          </Button>
          <Button variant="secondary">Sekunder</Button>
          <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" />}>
            Bahaya
          </Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="icon" aria-label="Tambah item">
            <Plus className="h-5 w-5" />
          </Button>
          <Button isLoading>Memuat</Button>
          <Button disabled>Nonaktif</Button>
          <Button size="sm">Kecil</Button>
          <Button size="lg">Besar</Button>
        </CardContent>
      </Card>

      {/* Input & Select */}
      <Card>
        <CardHeader>
          <CardTitle>Input &amp; Select</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Input label="Kode Barang" placeholder="ELK-0012" helperText="Format PREFIKS-NNNN" />
          <Input
            label="Jumlah Keluar"
            defaultValue="99"
            error="Stok hanya tersisa 8 lembar."
          />
          <Select
            label="Kategori"
            placeholder="Pilih kategori"
            options={[
              { value: 'ELK', label: 'Elektrikal' },
              { value: 'MEK', label: 'Mekanik' },
              { value: 'ALT', label: 'Alat Tangan' },
            ]}
          />
          <Select
            label="Lokasi"
            error="Lokasi asal wajib dipilih."
            options={[{ value: 'RAK-A', label: 'RAK-A' }]}
          />
        </CardContent>
      </Card>

      {/* Badge & StatusBadge */}
      <Card>
        <CardHeader>
          <CardTitle>Badge &amp; StatusBadge</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <StatusBadge status="AMAN" />
          <StatusBadge status="MENIPIS" />
          <StatusBadge status="HABIS" />
          <StatusBadge status="DIPINJAM" />
          <StatusBadge status="TERLAMBAT" />
          <StatusBadge status="DIKEMBALIKAN" />
          <StatusBadge status="CONSUMABLE" />
          <StatusBadge status="TOOL" />
          <Badge tone="neutral">Info umum</Badge>
        </CardContent>
      </Card>

      {/* Modal, ConfirmDialog, Toast */}
      <Card>
        <CardHeader>
          <CardTitle>Modal, ConfirmDialog &amp; Toast</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Buka Modal
          </Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Buka Konfirmasi
          </Button>
          <Button variant="primary" onClick={() => showToast('success', 'Transaksi berhasil disimpan.')}>
            Toast Sukses
          </Button>
          <Button variant="secondary" onClick={() => showToast('error', 'Gagal menyimpan transaksi.')}>
            Toast Galat
          </Button>
          <Button variant="secondary" onClick={() => showToast('info', 'Stok diperbarui.')}>
            Toast Info
          </Button>
        </CardContent>
      </Card>

      {/* Skeleton & EmptyState */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Skeleton</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </CardContent>
        </Card>

        <EmptyState
          title="Belum ada barang"
          description="Tambahkan barang pertama ke inventaris workshop Anda."
          action={<Button size="sm">Tambah Barang</Button>}
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Contoh Modal"
        footer={<Button onClick={() => setModalOpen(false)}>Tutup</Button>}
      >
        <p>Konten dialog berada di sini. Tekan Escape atau klik di luar untuk menutup.</p>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          showToast('info', 'Aksi dikonfirmasi.');
        }}
        title="Nonaktifkan Pengguna?"
        description="Pengguna yang dinonaktifkan tidak dapat login ke sistem."
        confirmLabel="Nonaktifkan"
        variant="danger"
      />
    </div>
  );
}
