-- Memblokir UPDATE dan DELETE pada tabel Transaction dan TransactionLine (BR-01)
CREATE TRIGGER `trg_trx_no_update` BEFORE UPDATE ON `Transaction`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Transaksi tidak dapat diubah';
END;

CREATE TRIGGER `trg_trx_no_delete` BEFORE DELETE ON `Transaction`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Transaksi tidak dapat dihapus';
END;

CREATE TRIGGER `trg_line_no_update` BEFORE UPDATE ON `TransactionLine`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baris transaksi tidak dapat diubah';
END;

CREATE TRIGGER `trg_line_no_delete` BEFORE DELETE ON `TransactionLine`
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Baris transaksi tidak dapat dihapus';
END;

-- Stok per lokasi tidak boleh negatif (BR-03)
ALTER TABLE `StockLevel` ADD CONSTRAINT `chk_stock_nonneg` CHECK (`quantity` >= 0);
