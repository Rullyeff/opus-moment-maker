# Perbaiki hook dan hasil unduhan

- [x] Utamakan pembahasan utuh melalui transkripsi suara asli dan pemilihan bagian berdasarkan isi; jumlah adalah batas atas, semua klip maksimal 3 menit, tanpa kembali ke potongan waktu saat analisis gagal.
- [x] Uji aturan keutuhan, batas pilihan durasi, persetujuan dan kegagalan tanpa pengganti: 114 tes lulus; uji layar dengan AI simulasi mengurangi 50 menjadi 2 klip, unduhan H.264/AAC berhasil. File uji remux tepat 180 detik.
- [x] Hapus tampilan halaman awal dan arahkan pembukaan aplikasi langsung ke dashboard; tes pengalihan dan uji layar alamat utama berhasil.
- [ ] Periksa keutuhan pembahasan pada video asli dengan layanan AI nyata — menunggu video contoh pengguna dan izin pengiriman suaranya. Uji layar sejauh ini memakai jawaban AI simulasi, bukan verifikasi kualitas transkripsi nyata.

- [x] Kurangi memori: pratinjau hanya dibuka saat diputar, lepaskan pemutar tak aktif, batasi cache dan pecah ZIP besar; pembacaan jeda memakai potongan file dan tidak menimbun semua bingkai audio.
- [x] Uji pergantian pratinjau, pembuatan ulang, unduhan tunggal H.264/AAC, dan ZIP berisi delapan klip; hanya pemutar utama tersisa setelah ekspor, 95 tes lulus. Video asli pengguna belum tersedia.

- [x] Tambahkan pilihan durasi ditentukan sistem dengan jeda suara lebih luas dan batas maksimal 3 menit; 92 tes lulus dan uji layar menghasilkan klip 2:09 serta 2:24. Pemahaman isi/topik belum tersedia; video asli tetap menunggu unggahan.

- [x] Hapus fitur hook: tidak ada lagi teks hook di pratinjau, kartu klip, maupun hasil unduhan.

- [x] Perbarui judul bawaan agar mengundang rasa penasaran dengan bahasa santun bernuansa Islami; 32 tes lulus dan unduhan uji memakai judul klip yang tampil.

- [x] Tambahkan pilihan otomatis minimal 45 detik tanpa batas maksimum tetap; 32 tes lulus dan video uji 180 detik menghasilkan dua klip 90 detik, termasuk pemeriksaan tampilan ponsel.

- [x] Samakan nama file hasil unduhan dengan judul klip; unduhan tunggal dan isi ZIP memakai judul yang sama.

- [x] Izinkan klik unduh beberapa klip beruntun melalui antrean bersama dan simpan otomatis; dua unduhan tunggal dan ZIP berhasil diklik tanpa menunggu dan tersimpan tanpa error.

- [x] Pulihkan konfigurasi audio sumber yang hilang melalui decoder browser; verifikasi unduhan tunggal dan ZIP tetap bersuara dengan waktu awal gambar/audio 0.
- [x] Periksa penghapusan audio menghentikan semua pemutar, menghapus audio pengganti, mengaktifkan suara asli, dan unduhan berisi nada asli 440 Hz bukan audio pengganti 660 Hz.

- [x] Ulangi dan perbaiki ketidaksinkronan suara/gambar: audio berhenti saat buffering, mengikuti seek, dan diputar bersama video.
- [x] Verifikasi waktu awal gambar/audio 0 pada hasil unduhan dan nada 880 Hz dari bagian sumber yang benar; unduhan tunggal dan ZIP berhasil, 57 tes lulus.
- [x] Tambahkan mode audio mengikuti waktu video untuk menghindari bagian suara yang salah, tanpa mengubah mode musik berulang; cache menyertakan mode audio.

- [x] Tambahkan pemulihan “Decoding error” dengan percobaan ulang decoder software; unduhan tunggal dan ZIP dengan audio pengganti lulus uji kegagalan terkontrol.

- [x] Pindahkan hook ke bawah dengan ukuran kecil yang sama pada pratinjau dan unduhan.
- [x] Periksa format, gambar, suara, durasi, dan kelancaran video unduhan; perbaiki alur tunggal dan ZIP.
- [x] Uji hasil video dan tampilan desktop maupun ponsel.
- [x] Perbaiki penolakan klip saat audio sumber tidak didukung; simpan video tanpa suara dengan pemberitahuan.
- [x] Uji unduhan tunggal dan batch untuk audio AAC, AC-3, dan video tanpa suara.
- [x] Pertahankan suara AC-3/E-AC-3 dalam unduhan, bukan membuang trek audio.
- [x] Verifikasi suara pada file klip tunggal dan ZIP serta jalankan tes regresi.
- [x] Ulangi penolakan audio dengan DTS dan tambahkan decoder tanpa membuang suara.
- [x] Uji klip tunggal, ZIP baru, dan ZIP campuran cache; verifikasi AAC bersuara dan 39 tes lulus.
- [ ] Konfirmasi penyebab pada video asli pengguna — menunggu video sumber yang belum diberikan.
- [x] Tambahkan unggahan audio pengganti dengan pratinjau dan penghapusan audio.
- [x] Sertakan audio pengganti dalam ekspor satuan dan ZIP, serta batalkan cache ketika audio berubah.
- [x] Uji unggahan, pratinjau, suara pada hasil unduhan, dan ekspor paralel; 46 tes lulus.
- [x] Ulangi kegagalan decoder pada tombol unduh dan verifikasi file tunggal serta ZIP berhasil disimpan setelah pemulihan.
- [ ] Periksa ketidaksempurnaan hasil pengguna — menunggu video sumber atau contoh hasil bermasalah.
- [x] Tampilkan durasi setiap klip pada kartu dan total durasi semua klip; 72 tes lulus dan pratinjau menampilkan "Durasi 0:30" tanpa menutupi tombol.
- [x] Pulihkan “Encoding error (Unexpected frame format)” dengan encoder software baru; 82 tes lulus, unduhan tunggal dan ZIP sama-sama berhasil setelah error disimulasikan, dan MP4 30 detik tetap bersuara. Video asli pengguna belum diuji karena belum diunggah.
- [x] Tambahkan deteksi jeda suara asli secara bertahap dan sesuaikan batas klip tanpa melanggar durasi pilihan; jika jeda tidak cocok atau suara tidak terbaca, tampilkan pemberitahuan dan pertahankan rencana awal.
- [x] Uji penyesuaian jeda dan batas durasi: 89 tes lulus; video uji lokal menghasilkan tiga klip 54–58 detik mengikuti jeda. Unduhan H.264/AAC 58 detik berakhir dalam hening yang diketahui. Video asli pengguna tetap menunggu unggahan.
