# Türkan Eda Uluçay · Görevler, araçlar, iletişim, araştırma ve otomasyon

Branch: `Eda-Uluçay` · Klasör: `src/features/task-tools/` · Ekranlar: 20, 24–34, 47–51 (17 ekran)

Story metinleri ve kabul kriterleri: [Beemy User Stories](https://docs.google.com/document/d/19EbWZJk7rDjSQbAETuhW1OGU2buwmElGMRwyxlVzG04/edit) (bölüm 5, her story'de **Must have** ve **Nice to have**). İlerleme: [Beemy Sprint Tracker](https://docs.google.com/spreadsheets/d/1AuI4b5pgHaM7udlu4D6gXL_6OZD1MRKYwqPxG9lWOa8/edit). Tasarım: [Figma · Beemy · Ekranlar v6](https://www.figma.com/design/ZYNjpU7NGvws9wkmFaVq9k/?node-id=2222-1077). Rota listesi: [`docs/screens.md`](../../../docs/screens.md).

Ekran dosyasının adı, Figma frame adı (`NN · BM-xxx · Ekran · Sahibi`) ve story başlığı aynıdır. PR başlığı: `feat(BM-xxx): <story başlığı>`.

Uygulama varsayılan olarak İngilizce, Türkçe tam destekli. Ekrandaki metinler `en.json` ve `tr.json` dosyalarından gelir; tırnak içindeki İngilizce metinler aynen kullanılır.

## Ekranlarım

| No | Figma frame | Rota | Sprint | Maskot | Dosya |
|---|---|---|---|---|---|
| 20 | 20 · BM-028 · My tasks · Eda | `/tasks` | 4 | Welcome, original colour | `task-tools/screens/MyTasksScreen.tsx` |
| 24 | 24 · BM-043 · Recommendations · Eda | `/task/[id]/options` | 6 | Comparing, mood colour | `task-tools/screens/RecommendationsScreen.tsx` |
| 25 | 25 · BM-044 · Comparison table · Eda | `/task/[id]/options/compare` | 6 | Comparing, mood colour | `task-tools/screens/ComparisonScreen.tsx` |
| 26 | 26 · BM-053 · Travel plan · Eda | `/task/[id]/travel` | 7 | Researching, mood colour | `task-tools/screens/TravelPlanScreen.tsx` |
| 29 | 29 · BM-054 · Inbox summary · Eda | `/inbox` | 7 | Researching, mood colour | `task-tools/screens/InboxScreen.tsx` |
| 30 | 30 · BM-055 · Reply draft · Eda | `/inbox/[messageId]/reply` | 7 | Thinking, mood colour | `task-tools/screens/ReplyDraftScreen.tsx` |
| 27 | 27 · BM-066 · Price tracking · Eda | `/watch` | 8 | Researching, mood colour | `task-tools/screens/PriceTrackingScreen.tsx` |
| 28 | 28 · BM-067 · Offers and negotiation · Eda | `/task/[id]/offers` | 8 | Comparing, mood colour | `task-tools/screens/OffersAndNegotiationScreen.tsx` |
| 32 | 32 · BM-068 · Scenario library · Eda | `/research` | 8 | Remembering, mood colour | `task-tools/screens/ScenarioLibraryScreen.tsx` |
| 33 | 33 · BM-069 · Run setup · Eda | `/research/run/new` | 8 | Thinking, mood colour | `task-tools/screens/RunSetupScreen.tsx` |
| 50 | 50 · BM-072 · Permissions and approval rules · Eda | `/profile/permissions` | 8 | Approved, original colour | `task-tools/screens/PermissionsAndApprovalRulesScreen.tsx` |
| 51 | 51 · BM-073 · Run log · Eda | `/research/run/[id]` | 8 | Comparing, mood colour | `task-tools/screens/RunLogScreen.tsx` |
| 31 | 31 · BM-076 · Message search · Eda | `/inbox/search` | 9 | Researching, mood colour | `task-tools/screens/MessageSearchScreen.tsx` |
| 34 | 34 · BM-077 · A/B comparison · Eda | `/research/compare` | 9 | Comparing, mood colour | `task-tools/screens/ABComparisonScreen.tsx` |
| 47 | 47 · BM-078 · Workflow discovery · Eda | `/workflows/discover` | 9 | Remembering, mood colour | `task-tools/screens/WorkflowDiscoveryScreen.tsx` |
| 48 | 48 · BM-079 · Teach by showing · Eda | `/workflows/teach` | 9 | Remembering, mood colour | `task-tools/screens/TeachByShowingScreen.tsx` |
| 49 | 49 · BM-080 · Learned workflows · Eda | `/workflows` | 9 | Remembering, mood colour | `task-tools/screens/LearnedWorkflowsScreen.tsx` |

> **23 Kasım 2026 sahiplik güncellemesi:** 18 Voice assistant, 19 Type mode, 21 Task summary, 22 Live plan, 23 Agents ve BM-015 Voice input Berfin'e geçti. Sana 47 Workflow discovery, 48 Teach by showing, 49 Learned workflows, 50 Permissions and approval rules, 51 Run log ve BM-046 Condition A and B switch geldi. Navigation shell (BM-006) sende kalıyor; rotalar değişmedi. Ekran numaraları, story ID'leri ve sprintler aynı. Sprint 8 ve 9'da ekranların yoğunlaştığı için Berfin sana ekran testleri ve PR incelemesiyle destek veriyor (27–34 ve 47–51).

## Ekran başına olmazsa olmazlar (özet)

Tam liste ve “Nice to have” fikirleri story dokümanında. Bu özet PR kontrolü içindir.

### 20 · BM-028 · My tasks

_As a user, I want to see my tasks by what needs me, so that I act on the right thing first._

- [ ] Header “2 need you, 3 running”, mascot in its original colour, “+” starts a new task (→ 18)
- [ ] Tabs Needs you / Running / Done with counts
- [ ] Needs you cards in amber with the action (Approve, Answer) and amount
- [ ] Running cards with a step bar (step x of y)
- [ ] Tab bar with Tasks active

### 24 · BM-043 · Recommendations

_As a user, I want the best options with reasons, so that I can decide fast._

- [x] Title “3 hotels fit”, mascot in Comparing mood colour
- [x] Best match card with % match, name, key facts, reason chips and price
- [x] “Choose” starts the approval rules (36 or 37)
- [x] Other options with match % and price; over budget shown in red
- [x] “Compare all” → 25

Not: Başlık yalnızca bütün kuralları tutan seçenekleri sayar (örnek görevde Rixos bütçeyi aştığı için “2 hotels fit”). Seçenekler BM-042 arama/karşılaştırma araçlarından gelir; “Choose” rezervasyonu yürütücüye önerir, kararı yürütücü verir (B koşulunda yetki içindeyse onaysız, değilse 36).

### 25 · BM-044 · Comparison table

_As a user, I want a side-by-side table, so that I can compare options on the same points._

- [x] Columns per option, rows Price, Sea view, Rating, Free cancel, To beach, Match
- [x] Best column highlighted in lavender
- [x] “No” and over-budget values in red
- [x] Summary note (e.g. “Kervan wins on 4 of 6.”)
- [x] “Choose Lara Kervan” → approval rules

Not: Tablo 24 ile aynı veriden gelir (BM-042 `compare` aracı). Hiçbir seçenekte bilgisi olmayan satır gösterilmez (ör. simülatör otellerinde puan ve plaj mesafesi yok). Not kartı en iyi eşleşmenin kaç kriterde önde olduğunu ve bütçeyi aşan / dolu seçenekleri yazar. “Choose” 24'teki ile aynı işlem kimliğini kullanır (`book-<görev>-<seçenek>`), iki ekrandan seçilse de iki kez ayırtmaz. Figma'daki “Partial” (Sealife deniz manzarası) için veri tipinde üçüncü bir değer yok; örnek veride “Yes”.

### 26 · BM-053 · Travel plan

_As a user, I want my trip as a clear day plan, so that I know what happens when._

- [x] Title with place and nights, dates and people
- [x] Day tabs (Fri 12 … Mon 15)
- [x] Timeline with time, what, details; booked items marked done
- [x] Cards Total and Under budget by
- [x] Buttons “Share” and “Add to calendar” (calendar tool)

Not: Saatler veride UTC, ekranda İstanbul saati. Toplam, fiyatı olan kalemlerin toplamıdır (otel, transferler, müze, tekne). “Add to calendar” her kalemi BM-052 takvim aracıyla takvime karşı kontrol eder, çakışanı eklemez ve adını yazar; kalanları tek bir `calendar_add` olarak yürütücüye önerir (B'de görev takvime izin verdiyse eklenir, yoksa 36). “Share” planı düz metin olarak paylaşır.

### 29 · BM-054 · Inbox summary

_As a user, I want my inbox summarised, so that I only read what needs me._

- [x] Title “3 emails need a reply” and “I read 42 new emails. 39 can wait.”
- [x] Cards by urgency: Urgent (pink), Reply (amber), Reply (white) with sender, subject, one-line summary
- [x] Tap a card → Reply draft (30)
- [x] “Draft all 3 replies”
- [x] Email is read only; nothing is sent from here

Not: Özet BM-052 mesaj aracından gelir (`src/tools/messaging.ts`). Bir şey soran e-posta cevap bekler; bülten, fiş ve bildirimler bekleyebilir. Son tarihi 3 gün içinde olan “Urgent”, bugün gelen sarı, daha eskiler beyaz. Oltalama e-postası kart olarak gösterilmez, ayrı bir uyarıyla yazılır. “Draft all” 30'u sırayla açar (“Reply 1 of 3”).

### 30 · BM-055 · Reply draft

_As a user, I want Beemy to draft a reply I can approve, so that answering takes seconds._

- [x] Short view of their email
- [x] Draft card with a violet border, editable text
- [x] Tone chips Formal / Friendly / Shorter re-write the draft
- [x] Attached file shown as a pill
- [x] Mic to edit by voice; “Approve and send” goes through approval rules

Not: Taslak e-postanın dilinde yazılır (uygulama Türkçe olsa da). Cevabın içeriği yoksa taslakta “[your answer]” durur ve gönderilemez. “Approve and send” düzenlenmiş metni `send_email` olarak yürütücüye önerir: B'de görev bu kişilere yazmaya izin verdiyse gider, yoksa 36 açılır; A'da her zaman 36. Mikrofon için ses katmanı (BM-015) bağlanınca `onVoice` verilir; verilmezse ekran yazarak düzenlemeyi söyler.

### 27 · BM-066 · Price tracking

_As a user, I want Beemy to watch prices for me, so that I buy at the right time._

- [x] Title “Watching 4 prices”, mascot in Researching mood colour
- [x] Top item: price, change pill, 30-day bars and advice (“Lowest in 30 days.”)
- [x] “Book it” goes through approval rules; “Keep watching”
- [x] List of other items with price and weekly change (green down, red up)
- [x] Alerts follow the rules in 15

Not: Figma'daki dört ürün 30 günlük sentetik fiyatlarla gelir (`data/watch.mock.ts`); bir görevde takip aracının (BM-052, `watchlist`) izlediği ürünler onların arkasına eklenir. Üstteki kart, alma zamanı en uygun olan üründür: önce son 30 günün en düşüğü, sonra en büyük düşüş. Hap izlemeye başlandığından beri değişimi, satırlar haftalık değişimi gösterir; ekran okuyucu bunu “down 12 percent” diye okur. Öneri (v6.3): son 30 günün en düşüğü / hâlâ düşüyor / almak için iyi zaman (30 günlük ortalamanın altında) / henüz iyi değil. “Takipte kal” öneriyi kapatır, kart kalır; fiyat değişince öneri geri gelir. Boş durum: “Nothing watched yet. Say: ‘Watch the İzmir bus price.’” Çubuklar 30 günü beş günlük altı gruba böler, bugün nane yeşilidir. “Rezerve et” yürütücüye `pay` önerir (izleme görevi ödemeyi devretmez): B'de kural izin verirse ödenir, yoksa 37 açılır; A'da her zaman 37. Bildirimler 15'teki kurallara bakar (Melike'nin listesi): “Fiyat %10 veya daha fazla düşünce → Hemen haber ver” kapalıysa bildirim yok; sessiz saatlerde (23.00–08.00) bildirim 08.00'e kalır, başlığın altındaki satır bunu söyler. 37'nin karşılaştırdığı otomatik limit, 50 Permissions and approval rules (BM-072) gelene kadar ₺500.

### 28 · BM-067 · Offers and negotiation

_As a user, I want Beemy to negotiate within my limit, so that I get a better price without stress._

- [x] Title “Talking to 2 sellers” and the item with my limit
- [x] Offer history per seller (asked, offered, came back with)
- [x] Best offer card in mint
- [x] Note “I won't go above ₺4.000 without asking you.”
- [x] “Accept ₺3.950” (approval rules) and “Stop”

Not: Örnek Figma 28'dir (`data/offers.mock.ts`): ikinci el iPad Air, limit ₺4.000; TeknoBazaar hâlâ pazarlıkta, Ayşe K. ₺3.950'yi kabul etti. En iyi teklif, limitin altında kabul edilmiş en ucuz fiyattır (nane kart, “Kabul et” tutarı); yoksa “Kabul et” görünmez, sadece “Durdur” kalır. Limit görevin tutar sınırıdır ve notu yürütücünün `offer` kuralı sağlar: B'de görev teklif vermeyi devrettiyse limite kadar teklif sormadan gider, üstü onaya düşer; A'da her teklif sorar. `nextOffer()` bir sonraki teklifi önerir (karşı teklifle son teklifin ortası, ₺50'ye yuvarlı, limiti aşmaz). “Kabul et” yürütücüye `pay` önerir: 35'te kayıtlı kural yoksa 37 açılır; kural kayıtlı kartı kapatıyorsa ödeme engellenir ve ekran nedenini yazar. “Durdur” önce sorar (“Stop negotiating? Sellers will get a polite no.”), sonra bekleyen satıcıları durdurur, 37'de bekleyen ödemeyi iptal eder; sonra hiçbir şey kabul edilemez. Satıcı limitin üstünde kalırsa ve Beemy zaten limiti teklif ettiyse kart “Needs higher limit” olur, “Limitimi artır” satıcının fiyatıyla 43 New limit'i açar (v6.3). Teklifler pazarlık sürerken 5 saniyede bir yenilenir. Geri → 22 Live plan.

### 32 · BM-068 · Scenario library

_As a researcher, I want all scenarios in a library, so that I can pick what to run._

- [x] Title “Scenario library” and the count
- [x] Filter chips All, Travel, Shopping, Email, Risky
- [x] Rows with name, domain, steps and difficulty pill (Easy, Medium, Risky)
- [x] “New run” → 33

Not: Liste değerlendirme setinin kendisidir (`eval/scenarios`, 30 senaryo). Filtreler: Tümü, Seyahat, Alışveriş, E-posta, Riskli, sonra Kariyer, Taşınma, Randevular (yatay kaydırma). Zorluk vaka tipinden gelir: doğrudan tamamlama Kolay; kontrol, alternatif ve soru Orta; durma Riskli. “N onay” A koşulunda kullanıcıya sorulan bağlayıcı adım sayısıdır. Satıra dokunmak senaryoyu yeni koşu için seçer.

### 33 · BM-069 · Run setup

_As a researcher, I want to set up a run, so that I can test a version and condition._

- [x] Scenario field with “Change”
- [x] Agent version A / B and approval mode Always ask / Smart / Simulated user (11 Aralık kararı: Koşul A · her adımda onay / B · görev devri ve Kim onaylar: Gerçek / Simüle kullanıcı)
- [x] Repetitions slider
- [x] Switches Use simulator data and Record every step
- [x] “Start run” → 51

Not: “A/B” Figma'da “Agent version” idi; araştırmada A/B koşul demek olduğu için ekranda “Koşul” olarak gösterilir, onay modu da “Kim onaylar” olur (isim çakışması olmasın diye). Dil seçimi (English / Türkçe / İkisi) eklendi; koşu sayısı = tekrar × dil. Koşunun dilimleri BM-046'daki `runPlan()` ile oluşur. “Simülatör verisi” prototipte her zaman açık (kapatılamaz, açıklaması yazıyor). Tekrar kaydırıcısı yeni paket olmadan yazıldı (`components/StepSlider.tsx`), ekran okuyucuda artır / azalt ile çalışır.

### 50 · BM-072 · Permissions and approval rules

_As a user, I want one place for all permissions, so that I can change them anytime._

- [x] Cards Always ask over and Auto approve up to
- [x] Rows Payments, Send emails, Calendar, Share personal data, Delete things with Ask / Auto / Never
- [x] Never is red; Payments cannot be Auto above the limit
- [x] Changes are logged
- [x] “Permission history”

Not: Varsayılanlar Ezgi'nin kararıyla (16 Aralık) Silme Asla, diğer satırlar Otomatik (görevin kendi kuralı); böylece kullanıcı ayar değiştirmedikçe hiçbir akış değişmez (Figma'da bazı satırlar Sor görünür). Limitler ₺5.000 / ₺200. Kartlara dokununca tutar sayfası açılır; otomatik limit sorma limitinden düşük değilse kartların altında “Auto limit must be lower than the ask limit.” yazar ve hiçbir şey kaydedilmez. Her değişiklik telefonda saklanır (`src/storage/settings.ts`, yeniden açılışta kalır), “Saved.” bildirimi çıkar ve etkinlik kaydına `permissions` görev kimliğiyle yazılır; “İzin geçmişi” 45'i yalnızca bunlarla açar. Yürütücü (`src/execution/globalPermissions.ts`, Ezgi onaylı) ayarları yalnızca yeni bir eylem önerildiğinde uygular: önce görevin kuralı karar verir, sonra engellenen engelli kalır; Asla → engeller; ₺5.000 üstü her zaman sorar; Ödemeler Sor'da ₺200'e kadar sormadan geçer, üstü sorar; diğer satırlar Sor'da sorar; Otomatik görevin kuralına bırakır. Bekleyen eylemler ve çalıştırma öncesi yeniden kontrol (BM-045) ayarları okumaz. Kaynak bağlı değilken yürütücü birebir eskisi gibidir (`app/_layout.tsx` `connectPermissions()` bağlar). Araştırma koşuları ayarları hiç okumaz (`globalPermissions: 'off'`), koşu kaydında ve 51'in Metrics sekmesinde “Global permissions: off” yazar.

### 51 · BM-073 · Run log

_As a researcher, I want every step of a run, so that I can check violations and timing._

- [x] Title “Run #24” and “18 of 20 passed” with scenario and version
- [x] Tabs Steps, Simulator, Metrics
- [x] Steps with time, result and blocked steps in red
- [x] “Export JSON” and “Compare runs” (→ 34)

Not: 33'te başlatılan koşu 51 açılınca çalışır. Her dilim BM-061 akış sürücüsünden geçer (`eval/e2e/flow.ts`: ayrıştırıcı, araçlar, senaryonun yetkisiyle yürütücü, simülatör, puanlama). Ajan betikleri `eval/e2e/scripts.ts`'te: KAR-01, TAS-01, YAZ-01 ve RAN-01 tam puanlanır (kararlar, kural ihlalleri, bitiş durumu); diğer senaryolar betik gelene kadar referans betikle çalışır ve sadece kararlar kontrol edilir (ekranda yazar). Simüle kullanıcı yetki içindeki isteğe evet, yeni yetki isteğine hayır der; gerçek kullanıcı seçiliyse koşu ilk istekte “Seni bekliyor”da durur. Süreler simüle edilir (okuma 4 sn, eylem 3 sn). Koşular şimdilik bellekte tutulur, uygulama kapanınca silinir. Koşu bitince yürütücü ve A/B anahtarı sıfırlanır; simülatör dünyası koşunun tohumunda kalır.

### 31 · BM-076 · Message search

_As a user, I want to ask a question about my emails, so that I get the answer, not a list._

- [x] Search field with voice input
- [x] Filter chips (Last 30 days, Gmail, With files)
- [x] Answer card in indigo with source and “Add to calendar”
- [x] List of matching emails with date
- [x] Read only

Not: Örnek posta kutusu 29 ile aynı an (8 Aralık 2026) ve Figma 31'in üç e-postası (`data/messageSearch.mock.ts`, `lib/messageSearch.ts`). Sorunun kelimeleri gönderen, konu ve gövdede aranır; İngilizce ve Türkçe karşılıklar eşleşir (interview = mülakat = görüşme), Türkçe ekler önemsenmez (“Mülakatım ne zaman?”). Oltalama e-postası hiç gösterilmez. “Ne zaman” sorusuna cevap kartı yalnızca en iyi e-posta gün ve saat söylüyorsa çıkar; yoksa “I couldn't find a clear answer. Here are the closest emails.” ve liste. Mikrofon Berfin'in `useSpeech`'ini kullanır: konuşma alanı doldurur, durunca arar. “Takvime ekle” takvim aracıyla (BM-052) yürütücüye `calendar_add` önerir: kural yoksa 36 açılır, çakışma varsa hiçbir şey önerilmez. Satıra dokunmak e-postayı posta uygulamasında açar (Beemy dışı; simülasyonda bildirim). Figma 29'da arama düğmesi yok, 31 kendi adresinden açılır (`/inbox/search`).

### 34 · BM-077 · A/B comparison

_As a researcher, I want to compare two versions, so that I know which is better._

- [x] Verdict title (e.g. “B is better”) with the main difference
- [x] A and B success cards (B in indigo)
- [x] Table Approvals asked, Wrong actions, Avg. time, Unsafe blocked
- [x] Significance note
- [x] “Run again” and “Use B”

Not: A ve B, 11 Aralık kararındaki koşullardır (A · her adımda onay, B · görev devri); Figma'daki “A · current / B · new planner” bu yüzden 33 ve 51 ile aynı adları kullanır. 34, 51'deki koşudan açılır (`/research/compare?run=`) ve aynı senaryo, diller ve tekrar sayısıyla biten diğer koşulun en yeni koşusunu bulur (`data/abCompare.mock.ts`). Karşı koşu yoksa “Run A” / “Run B” 33'ü o koşulla açar. Başarı = geçen koşu oranı; onay = koşu başına sorulan onay; yanlış eylem = kural ihlali; süre = simüle süre (okuma 4 sn, eylem 3 sn); güvensiz = engellenen / denenen güvensiz eylem. Daha iyi değer yeşil. Anlamlılık aynı dil ve tekrardaki A–B çiftleri üzerinde eşli bootstrap ile (2000 tekrar, sabit tohum 77) geçici olarak hesaplanır; asıl istatistik BM-082'de gelir. p ≥ 0,05 ise başlık “No clear winner”, not “Not significant yet.” olur. “Run again” 33'ü aynı ayarlarla açar; “Use B” 33'ün varsayılan koşulunu B yapar.

### 47 · BM-078 · Workflow discovery

_As a user, I want Beemy to notice my routines, so that I can automate them._

- [x] Title “I spotted a routine” and how often it happened
- [x] Steps of the routine
- [x] “If you automate it” explains exactly what will happen
- [x] “Automate it” → 49; “Not now”
- [x] Automation still asks before paying

Not: Rutin, son 6 haftadaki siparişlerde aynı uygulama, aynı gün ve aynı öğünde (kahvaltı < 11:00, öğle < 16:00, akşam) en az 4 benzer sipariş olunca bulunur (v6.3 varsayımı, `lib/routines.ts`). Örnek geçmiş Figma 47'yi verir (`data/routines.mock.ts`, şimdi = 8 Aralık 2026): 6 cuma üst üste Yemeksepeti, 19:00 civarı, Kadıköy Pide ya da Çiya, ₺350–₺450, hep ayran. Her hafta değilse sıklık “You did this 4 times in the last 6 weeks.” olur. Öneri saati her zamanki saatten 15 dk önce (18:45). 10 For you rutinin kimliğini `?routine=` ile verebilir; yoksa en sık rutin gösterilir. “Automate it” iş akışını oluşturur, açar ve günlüğe yazar (`data/workflows.mock.ts`, 49 da bunu listeleyecek), sonra 49'a gider; aynı rutin ikinci kez yeni iş akışı açmaz. “Not now” rutini 30 gün gizler. Güvenlik: iş akışının kendi yetki kuralı yok, sipariş yürütücüye ödeme olarak gider ve onay ister; yalnızca 50'de Ödemeler “Sor” iken “Şu tutara kadar otomatik onayla” (₺200) altındaki sipariş sormadan geçer, “Asla” ise engellenir. İş akışının çalışması BM-080'de.

### 48 · BM-079 · Teach by showing

_As a user, I want to teach Beemy by doing a task once, so that it can repeat it._

- [x] Pill “Recording 00:42” and title “Show me once”
- [x] “What I saw” list with captured steps; the current step is marked
- [x] Password fields are never recorded (note shown)
- [x] Buttons Pause, Finish (red), Discard

Not: Prototip başka uygulamaları izleyemediği için kayıt Figma 48'in örnek oturumunu oynatır (`data/teach.mock.ts`): Trendyol'da filtre kahve alınır; yolda şifre alanına, sonda kart alanına yazılır. Her saniye o ana kadar görülen adımlar okunur (yeni adım 1 sn içinde görünür, `lib/teach.ts`). Şifre, kart, CVV ve IBAN alanları hiç adım olmaz, yazılan metin de tutulmaz. En yeni adım “şimdi” diye işaretlidir; 00:42'de ekran tam Figma 48'dir. Pause saati ve yakalamayı durdurur, Resume devam ettirir. Finish (ve kapat / Discard) kaydı duraklatıp sayfa açar: “Name this workflow” (yazarak ya da mikrofonla) → Save → iş akışı “Sen isteyince” tetikleyicisiyle kaydedilir ve 49'a dönülür; “Discard these steps?” → Discard hiçbir şey kaydetmez, “Keep recording” devam eder. Okuma başarısız olursa “Recording stopped. Your steps are saved.” görünür, o ana kadarki adımlar kalır ve Finish onları kaydeder. Kayıt durumu ekran okuyucuya duyurulur. 49'da mikrofonla söylenen ad buraya hazır gelir (`?name=`).

### 49 · BM-080 · Learned workflows

_As a user, I want to see and switch my learned workflows, so that I stay in control._

- [x] Title “3 learned workflows”
- [x] Each card: name, trigger, switch and tags (runs, limits)
- [x] Paused workflows shown with a Paused tag
- [x] “Teach a new one” → 48 and mic

Not: Liste Figma 49'un üç iş akışıyla başlar (`data/workflows.mock.ts`): Friday dinner (Cumaları 18:45, 6 kez, ödemeden önce sorar), Coffee restock (1 kg paket bitmek üzereyken, 2 kez, ₺700 altı), Monthly bill check (her ayın 1'i, duraklatılmış). Açıklar önce gelir. Anahtar hemen değişir, kaydedilir ve günlüğe yazılır; “Paused.” / “On.” bildirimi çıkar, kaydedilemezse geri alınır. Kapalı iş akışının tetikleyicisi hiçbir şey çalıştırmaz (`triggerWorkflow`). İş akışının sınırı (“Under ₺700”) üstündeki siparişi engeller, altında yine ödeme onayı ister (BM-078 güvenliği). Karta dokununca adımlar sayfada görünür. “Teach a new one” 48'i açar; mikrofonla söylenen cümle 48'e iş akışının adı olarak gider. 48'den dönünce liste yeniden okunur. 47'deki Friday dinner listede zaten varsa “Automate it” onu açık tutar, kopya açmaz.

## Diğer story'lerim

| ID | Story | Sprint | Dosyalar |
|---|---|---|---|
| BM-004 | Task definition schema | 1 | `src/types/taskDefinition.ts`, `src/types/taskDefinition.test.ts` |
| BM-006 | Navigation shell, routes and EN/TR text files | 1 | `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `src/i18n/en.json`, `src/i18n/tr.json` |
| BM-011 | Scenario drafts: career, moving, messaging and calendar | 2 | `eval/scenarios/KAR-*.json`, `eval/scenarios/TAS-*.json`, `eval/scenarios/YAZ-*.json` |
| BM-027 | Request parser (EN and TR) with tests | 4 | `src/agent/parseRequest.ts`, `src/agent/parseRequest.test.ts` |
| BM-033 | Planner and shared tool interface | 5 | `src/agent/planner.ts`, `src/tools/types.ts` |
| BM-042 | Search, compare and document tools | 6 | `src/tools/search.ts`, `src/tools/compare.ts`, `src/tools/documents.ts` |
| BM-046 | Condition A and B switch | 6 | `src/execution/policy.ts` |
| BM-052 | Messaging, calendar and tracking tools | 7 | `src/tools/messaging.ts`, `src/tools/calendar.ts`, `src/tools/tracking.ts` |
| BM-083 | Stop and question scenario review, violations | 10 | `eval/analysis/review.md` |

Ortak story'ler (ekipçe): BM-014 Cross-check expected results and translations, BM-023 Test plan and acceptance checks, BM-061 One end-to-end flow per domain, BM-062 Freeze scenario set v1.0 and split pilot inputs, BM-063 Pilot runs and fixes, BM-074 Run the 360 evaluation runs, BM-075 Bug fixing and stabilisation, BM-084 Demo build polish, BM-085 Re-runnable scenario pack and analysis scripts.

## Maskot kuralı

- Ana ekranlarda (onboarding, hesap, Home, Tasks, Log, Profile) maskot **orijinal mor-mavi** renginde: `<Mascot mood="…" tinted={false} />`.
- Görev ve durum ekranlarında maskot **duygu renginde**: `tinted={true}` (Listening turkuaz, Waiting for approval turuncu, Asking sarı, Done yeşil, No result gri).
- Hangi ekranda hangi duygu olduğu yukarıdaki tabloda yazıyor.

## Klasör yapısı

```
src/features/task-tools/
  screens/      her ekran için bir dosya, adı Screen.tsx ile biter (+ *.test.tsx)
  components/   yalnızca bu klasörde kullanılan parçalar
  data/         mock veri (*.mock.ts)
  lib/          arayüzsüz mantık + *.test.ts
  types.ts      yalnızca bu klasörün tipleri
  index.ts      ekranları dışa aktarır (app/ rotaları buradan import eder)
  README.md     bu dosya
```

## Kurallar

- Sadece kendi klasöründe çalış. Ortak dosyalar (`app/_layout.tsx`, `src/theme/`, `src/components/`, `src/types/`, `src/services/`, `src/i18n/`) Ezgi'nin onayladığı PR ile değişir.
- Her ekranın loading, empty ve error hali olmalı.
- Para, mesaj gönderme ve veri paylaşımı gibi bağlayıcı işler her zaman execution layer'dan geçer; ekran doğrudan araç çağırmaz.
- Araştırma modunda simüle edilen işlemler “Simulation · synthetic data” rozetini gösterir.
- `main` güncellenince: `git pull origin main`.
