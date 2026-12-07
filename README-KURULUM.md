# Yenrows Finans Takip — ücretsiz başlangıç paketi

Bu klasör, mevcut 2027 Excel çalışma kitabındaki ana kalemleri temel alan ilk web uygulaması/PWA prototipidir.

## Neler var?
- E-posta ve şifre ile giriş (Supabase Auth)
- Telefon ana ekranına eklenebilen PWA
- Ortak şirket gelir/gider kayıtları
- Excel'deki aylık gelir/gider kalemleri
- Cari hesap listesi
- Yıllık aylık karşılaştırma, net sonuç
- Açılış kasa/banka, varlık ve borç alanları
- CSV (Excel ile açılır), yazdır/PDF ve JSON yedekleme

## Ücretsiz yayınlama mimarisi
- GitHub Pages: statik uygulama barındırma
- Supabase Free: kimlik doğrulama ve PostgreSQL veritabanı
- Özel alan adı satın almadan GitHub'ın ücretsiz adresi kullanılabilir.
- Ücretsiz paketlerin limitleri ve koşulları değişebilir; limit aşımı, servis kesintisi veya sağlayıcı politika değişikliği halinde hizmet ücretsiz kalacağı garanti edilemez. Ücretli pakete otomatik geçiş yapmayın.

## Kurulum

### 1. Supabase projesi
1. Supabase hesabı açıp ücretsiz bir proje oluşturun.
2. Project Settings > API bölümünden `Project URL` ve `anon/public` anahtarını alın.
3. `config.js` içindeki `SUPABASE_URL` ve `SUPABASE_ANON_KEY` alanlarını doldurun.
4. Supabase > SQL Editor bölümünde `supabase-setup.sql` dosyasının tamamını çalıştırın.

**Önemli:** `service_role` anahtarını asla `config.js` içine koymayın. Yalnızca anon/public anahtarını kullanın. Veritabanı erişimi RLS politikalarıyla sınırlandırılır.

### 2. Yönetici hesabı ve çalışanlar
1. Supabase Dashboard > Authentication > Users > Add user ile kendi kullanıcı hesabınızı oluşturun.
2. SQL Editor'de dosyanın sonundaki `update public.profiles ... role='admin'` satırını kendi e-posta adresinizle düzenleyip çalıştırın.
3. Çalışan hesaplarını yine Authentication > Users > Add user ile yönetici oluşturur. Çalışanlara ayrı e-posta ve geçici şifre verin.
4. Bu sürümde çalışanlar aynı şirket verilerini görür ve kayıt ekleyebilir, düzenleyebilir, silebilir. Rol bazlı farklı izin ekranları sonraki geliştirme aşamasıdır.
5. Supabase Authentication ayarlarında herkese açık sign-up kapalı olsun; hesapları yalnızca yönetici oluştursun.

### 3. GitHub Pages ile yayınlama
1. GitHub'da yeni, tercihen private bir depo açın.
2. Bu klasördeki dosyaları depoya yükleyin.
3. Repository Settings > Pages bölümünde yayın kaynağını `Deploy from a branch`, dalı `main`, klasörü `/ (root)` seçin.
4. Kaydedin; GitHub size `https://KULLANICI.github.io/DEPO-ADI/` biçiminde ücretsiz bir adres verir.
5. `config.js` ayarlarını yapmadan uygulama veritabanına bağlanmaz.

### 4. Telefona uygulama gibi ekleme
- Android/Chrome: yayın adresini açın > menü > `Uygulamayı yükle` veya `Ana ekrana ekle`.
- iPhone/Safari: yayın adresini açın > Paylaş > `Ana Ekrana Ekle`.
- Uygulama güncellemeleri internet bağlantısıyla alınır.

## Finansal verilerin güvenliği ve yedek
- Güçlü, her kullanıcıya özel şifre kullanın; şifreleri mesaj gruplarında paylaşmayın.
- Düzenli olarak Ayarlar > Verileri yedekle (JSON) seçeneğiyle yedek indirin.
- JSON yedeklerini şifreli/erişimi kısıtlı bir yerde saklayın.
- Bu prototipte cari bakiye alanı manuel bakiyedir; işlem kaydından otomatik cari bakiye mutabakatı henüz yapılmaz.
- Excel'deki mevcut Ocak tutarları otomatik olarak veritabanına aktarılmadı. Kayıtların yanlışlıkla iki kez oluşmaması için önce kullanıcı onayı ve aktarım eşleştirmesi gerekir.
- Bu ilk sürüm muhasebe/ERP yazılımı yerine geçmez; resmi bilanço ve vergi kayıtları için muhasebe kontrolü gerekir.

## Geliştirme notları
Bu başlangıç sürümünde şirket içindeki bütün oturum açmış kullanıcılar ortak kayıtları görebilir ve düzenleyebilir. Kullanıcı bazlı kayıt geçmişi, sadece yöneticiye özel işlemler, otomatik yedekleme, Excel içe aktarma ve cari mutabakatı sonraki aşamada eklenmelidir.
