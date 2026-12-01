import type { Locale } from '~/i18n'

/** The text of the two legal pages, in both languages. It describes what the service really does today. */
export type LegalDoc = { title: string; updated: string; intro: string; sections: { h: string; p: string[] }[] }
export type LegalKey = 'privacy' | 'terms'

export const LEGAL: Record<LegalKey, Record<Locale, LegalDoc>> = {
  privacy: {
    en: {
      title: 'Privacy policy',
      updated: 'Last updated: 1 December 2026',
      intro: 'Gethereo is in beta. This page says plainly what we store, who else sees it, and what stays in your browser. It will be updated as the service grows.',
      sections: [
        { h: 'What we store', p: [
          'Your account: your email address and your password (the password is stored only as a secure hash by our authentication provider).',
          'Your projects: the idea you typed, the project name, the chat messages, the plan, the generated files of every version, the preview page of every version and, for a published site, the site itself.',
          'Build records: the steps of each build, token counts, the model cost and the credit ledger (what was reserved, charged and refunded).',
          'Per-project settings you add: the address and the public key of your own Supabase project, and public build variables. We refuse secret keys.',
        ] },
        { h: 'What we do not store', p: [
          'Pictures and documents you attach to a chat message are read in your browser and sent to a model only for that one message. We save a short note that something was attached, not the file and not its text.',
          'Your GitHub token is used once, for the push you ask for, and is not saved.',
          'We do not sell your data and we do not show advertising.',
        ] },
        { h: 'Who else sees your data', p: [
          'Cloudflare hosts the service and delivers it. It also provides anonymous traffic statistics.',
          'Supabase stores the database and handles sign-in.',
          'Third-party model providers: your idea, your chat messages, the plan and the generated code are sent to language models through OpenRouter and the companies behind those models, only to produce your answers and builds. Do not put secrets or other people\'s personal data into a prompt.',
          'Libraries: the preview of a project loads open-source libraries from esm.sh and jsDelivr into your browser, and the PDF reader loads from jsDelivr when you attach a PDF. Those services can see that your browser asked for them.',
          'GitHub receives your project only when you export it to your own account.',
        ] },
        { h: 'Cookies and storage in your browser', p: [
          'A sign-in cookie keeps you signed in until you sign out (up to about 400 days). It is needed for the service to work.',
          'Your language choice is remembered, and the idea you type before signing in is kept in local storage until you sign in.',
          'A site you build can use its own storage (for example its light or dark choice). That belongs to that site, not to us.',
        ] },
        { h: 'Keys and security', p: [
          'Model keys and database service keys exist only on the server as protected secrets. They are never sent to your browser and never written into your projects.',
          'Every table is protected so that you can only read your own rows. Code written for your project runs only in your browser, in an isolated frame, never on our server.',
          'Published sites are public to anyone with the link, and they ask search engines not to index them.',
        ] },
        { h: 'Your choices', p: [
          'You can rename, copy and delete projects, unpublish a site and download or export your code at any time. A deleted project disappears from your list (it is archived first).',
          'Fully erasing an account is not yet a self-service action during the beta.',
          'Gethereo is not meant for children under 16.',
        ] },
      ],
    },
    tr: {
      title: 'Gizlilik politikası',
      updated: 'Son güncelleme: 1 Aralık 2026',
      intro: 'Gethereo beta aşamasında. Bu sayfa neyi sakladığımızı, bunu başka kimin gördüğünü ve neyin tarayıcında kaldığını açıkça söyler. Hizmet geliştikçe güncellenecek.',
      sections: [
        { h: 'Neleri saklıyoruz', p: [
          'Hesabın: e-posta adresin ve şifren (şifre yalnızca kimlik doğrulama sağlayıcımızda güvenli bir özet olarak tutulur).',
          'Projelerin: yazdığın fikir, proje adı, sohbet mesajları, plan, her sürümün üretilen dosyaları, her sürümün önizleme sayfası ve yayınladığın sitenin kendisi.',
          'Build kayıtları: her build\'in adımları, token sayıları, model maliyeti ve kredi defteri (neyin ayrıldığı, harcandığı ve iade edildiği).',
          'Projeye eklediğin ayarlar: kendi Supabase projenin adresi ve açık anahtarı, ve herkese açık build değişkenleri. Gizli anahtarları reddediyoruz.',
        ] },
        { h: 'Neleri saklamıyoruz', p: [
          'Sohbete eklediğin görsel ve belgeler tarayıcında okunur ve yalnızca o tek mesaj için bir modele gönderilir. Bir şey eklendiğine dair kısa bir not saklarız, dosyayı ve metnini değil.',
          'GitHub anahtarın, istediğin gönderme için bir kez kullanılır ve kaydedilmez.',
          'Verilerini satmıyoruz ve reklam göstermiyoruz.',
        ] },
        { h: 'Verini başka kim görüyor', p: [
          'Cloudflare hizmeti barındırır ve ulaştırır. Ayrıca isimsiz trafik istatistikleri sağlar.',
          'Supabase veritabanını saklar ve girişi yönetir.',
          'Üçüncü taraf model sağlayıcıları: fikrin, sohbet mesajların, plan ve üretilen kod, yalnızca cevaplarını ve build\'lerini üretmek için OpenRouter ve bu modellerin arkasındaki şirketler aracılığıyla dil modellerine gönderilir. Bir isteme gizli bilgi veya başkalarının kişisel verisini yazma.',
          'Kütüphaneler: bir projenin önizlemesi açık kaynak kütüphaneleri esm.sh ve jsDelivr üzerinden tarayıcına yükler, PDF okuyucu da PDF eklediğinde jsDelivr üzerinden yüklenir. Bu servisler tarayıcının onları istediğini görebilir.',
          'GitHub, projeni yalnızca kendi hesabına dışa aktardığında alır.',
        ] },
        { h: 'Tarayıcındaki çerezler ve depolama', p: [
          'Bir oturum çerezi, çıkış yapana kadar (en fazla yaklaşık 400 gün) seni giriş yapmış tutar. Hizmetin çalışması için gereklidir.',
          'Dil seçimin hatırlanır, giriş yapmadan önce yazdığın fikir giriş yapana kadar yerel depolamada tutulur.',
          'Yaptığın bir site kendi depolamasını kullanabilir (örneğin açık veya koyu seçimi). Bu bize değil, o siteye aittir.',
        ] },
        { h: 'Anahtarlar ve güvenlik', p: [
          'Model anahtarları ve veritabanı servis anahtarları yalnızca sunucuda korumalı sırlar olarak durur. Tarayıcına hiç gönderilmez ve projelerine yazılmaz.',
          'Her tablo, yalnızca kendi satırlarını okuyabilmen için korunur. Projen için yazılan kod yalnızca senin tarayıcında, yalıtılmış bir çerçevede çalışır, sunucumuzda asla.',
          'Yayınlanan siteler bağlantıyı bilen herkese açıktır ve arama motorlarından kendilerini dizine eklememelerini ister.',
        ] },
        { h: 'Seçimlerin', p: [
          'Projeleri istediğin zaman yeniden adlandırabilir, kopyalayabilir ve silebilir, siteyi yayından kaldırabilir, kodunu indirebilir veya dışa aktarabilirsin. Silinen proje listenden kalkar (önce arşivlenir).',
          'Hesabın tamamen silinmesi, beta süresince henüz kendi başına yapılan bir işlem değil.',
          'Gethereo 16 yaşından küçük çocuklar için tasarlanmamıştır.',
        ] },
      ],
    },
  },
  terms: {
    en: {
      title: 'Terms of use',
      updated: 'Last updated: 1 December 2026',
      intro: 'These terms apply to Gethereo while it is in beta. By creating an account you agree to them.',
      sections: [
        { h: 'The service', p: [
          'Gethereo turns an idea into a web project: a plan, real multi-file code, automatic checks, a preview and, if you choose, a public page. It is a beta. It is provided as it is, it may change or be interrupted, and we do not promise that it is free of errors.',
        ] },
        { h: 'Your account', p: [
          'Keep your password to yourself. You are responsible for what happens under your account.',
        ] },
        { h: 'Your projects belong to you', p: [
          'The projects you create, their code and their content are yours. We claim no ownership of them. You can export them (a .zip file or your own GitHub repository) and use them anywhere.',
          'You must have the right to everything you give us: the text, pictures and documents you add. Stock photos used in sample content come from Unsplash and are subject to its licence.',
          'The code is written by language models. It can contain mistakes. Read it, test it and take responsibility for how you use it. Do not rely on a generated site for legal, medical or financial advice.',
        ] },
        { h: 'What you may not do', p: [
          'Do not use Gethereo for anything unlawful, for malware or phishing, to impersonate a person or an organisation, to harass, or to infringe the rights of others.',
          'Do not try to get around limits, attack the service or other users, or probe for other people\'s data.',
          'Published pages are public. We may unpublish or remove a page or a project that breaks these rules, and suspend an account that keeps doing so.',
        ] },
        { h: 'Credits', p: [
          'New accounts receive starter credits. A build or a change costs credits, and the cost is shown before you start. If a build fails or is stopped, the credits are refunded automatically.',
          'Credits have no cash value and cannot be transferred. There are no payments in the beta. If payments are added later, prices will be shown before you pay.',
          'To keep the service fair, there are limits: how many projects you can have, how many builds and messages per hour, how large a project can be and how long a build may run.',
        ] },
        { h: 'Liability', p: [
          'To the extent the law allows, we are not liable for lost profits, lost data or indirect damage that comes from using the beta. Keep your own copy of anything important by exporting it.',
        ] },
        { h: 'Changes', p: [
          'We may change these terms as the service grows. The date at the top shows the latest version. Continuing to use Gethereo means you accept the update.',
        ] },
      ],
    },
    tr: {
      title: 'Kullanım şartları',
      updated: 'Son güncelleme: 1 Aralık 2026',
      intro: 'Bu şartlar, Gethereo beta aşamasındayken geçerlidir. Hesap oluşturarak bunları kabul etmiş olursun.',
      sections: [
        { h: 'Hizmet', p: [
          'Gethereo bir fikri web projesine dönüştürür: plan, gerçek çok dosyalı kod, otomatik kontroller, önizleme ve istersen herkese açık bir sayfa. Beta sürümüdür. Olduğu gibi sunulur, değişebilir veya kesintiye uğrayabilir, hatasız olacağını vaat etmeyiz.',
        ] },
        { h: 'Hesabın', p: [
          'Şifreni kimseyle paylaşma. Hesabın altında olanlardan sen sorumlusun.',
        ] },
        { h: 'Projeler sana aittir', p: [
          'Oluşturduğun projeler, kodları ve içerikleri senindir. Üzerlerinde sahiplik iddia etmeyiz. Onları dışa aktarabilir (.zip dosyası veya kendi GitHub deponuz) ve istediğin yerde kullanabilirsin.',
          'Bize verdiğin her şey üzerinde hakkın olmalı: eklediğin metin, görsel ve belgeler. Örnek içeriklerde kullanılan stok fotoğraflar Unsplash\'tan gelir ve onun lisansına tabidir.',
          'Kod, dil modelleri tarafından yazılır. Hata içerebilir. Oku, test et ve nasıl kullandığının sorumluluğunu al. Üretilen bir siteye hukuki, tıbbi veya mali tavsiye için güvenme.',
        ] },
        { h: 'Neleri yapamazsın', p: [
          'Gethereo\'yu yasa dışı bir şey için, zararlı yazılım veya oltalama için, bir kişi ya da kurumun yerine geçmek, taciz etmek veya başkalarının haklarını ihlal etmek için kullanma.',
          'Sınırları aşmaya, hizmete veya diğer kullanıcılara saldırmaya ya da başkalarının verisini yoklamaya çalışma.',
          'Yayınlanan sayfalar herkese açıktır. Bu kuralları bozan bir sayfayı veya projeyi yayından kaldırabilir veya silebilir, bunu sürdüren bir hesabı askıya alabiliriz.',
        ] },
        { h: 'Krediler', p: [
          'Yeni hesaplara başlangıç kredisi verilir. Bir build veya değişiklik kredi harcar ve maliyeti başlamadan önce gösterilir. Bir build başarısız olursa veya durdurulursa kredi otomatik iade edilir.',
          'Kredilerin nakit değeri yoktur ve devredilemez. Beta süresince ödeme yoktur. İleride ödeme eklenirse fiyatlar ödemeden önce gösterilir.',
          'Hizmeti adil tutmak için sınırlar vardır: kaç proje tutabileceğin, saatte kaç build ve mesaj yapabileceğin, bir projenin ne kadar büyük olabileceği ve bir build\'in ne kadar sürebileceği.',
        ] },
        { h: 'Sorumluluk', p: [
          'Yasanın izin verdiği ölçüde, betanın kullanımından doğan kâr kaybından, veri kaybından veya dolaylı zarardan sorumlu değiliz. Önemli olan her şeyin kendi kopyasını dışa aktararak sakla.',
        ] },
        { h: 'Değişiklikler', p: [
          'Hizmet büyüdükçe bu şartları değiştirebiliriz. En üstteki tarih son sürümü gösterir. Gethereo\'yu kullanmaya devam etmen güncellemeyi kabul ettiğin anlamına gelir.',
        ] },
      ],
    },
  },
}
