# Source check: Documented and Reported stamps

The **Documented** and **Reported** stamps are hidden on the site from 7 Dec 2026
(`src/lib/evidence.ts`). The claims and their source links stay up; only the stamps are gone.
This is the list of every claim that carried one of those stamps, with the source it rests on.

For each one, open the source and check:
1. The source says what our sentence says, with no more and no less.
2. The level is right: **Documented** = a primary source or scholarship we opened ourselves;
   **Reported** = journalism or a secondary source without primary evidence.
3. The link still opens the right page.

Tick the box when it checks out. Note any fix next to it. When the list is done, a level can come
back by taking it out of `HIDDEN_EVIDENCE` in `src/lib/evidence.ts`, or the stamps can be removed
from the code for good.

The **Story people tell** stamp (the MICHELIN "Zhou dynasty" myth note in Stop 00 on the home page) is
not hidden and not on this list.

## Home page: Stop 00, the four books (all Documented)

`src/components/home/StopZero.astro`

- [ ] **1792, Suiyuan Shidan 隨園食單.** "Roasting on a fork is a technique, here for a duck: 上叉燒之.
  No dish is called char siu in this text." We read a transcription.
  [Wikisource, 第三節](https://zh.wikisource.org/wiki/%E9%9A%A8%E5%9C%92%E9%A3%9F%E5%96%AE/%E7%AC%AC%E4%B8%89%E7%AF%80)
- [ ] **1856, S. Wells Williams, Canton-dialect dictionary.** "ch‘á shiú: 'to roast on a fork'. Listed as
  a verb, under 叉 (fork)."
  [archive.org, page n47](https://archive.org/details/tonicdictionaryo00will/page/n47/mode/1up)
- [ ] **1907, Chalmers, rev. Dealy, English and Cantonese Dictionary.** "叉燒 ch‘a shiu: '(strips of) lean
  pork roasted on spits'. Listed as a food, under 'Spit'."
  [archive.org, page n474](https://archive.org/details/englishcantonese00chaluoft/page/n474/mode/1up)
- [ ] **1916–17, Qing Bai Lei Chao 清稗類鈔.** "Char siu (叉燒) is one of the cold plates of a late-night
  supper in Guangzhou restaurants. Prefaces dated 1916 and 1917."
  [Wikisource, 105](https://zh.wikisource.org/wiki/%E6%B8%85%E7%A8%97%E9%A1%9E%E9%88%94/105)

## Home page: Three waves

`src/components/home/ThreeWaves.astro`

- [ ] **Wave 1, 1850s–1930s (Reported).** "Chinese workers to California's gold mines from the 1850s and to
  Hawaiʻi's plantations in the late 1800s; Cantonese settlers were the dominant Chinese group in Kuala
  Lumpur until the 1930s." Three sources, one per place:
  - California: [US Office of the Historian, Chinese Immigration](https://history.state.gov/milestones/1866-1898/chinese-immigration)
  - Hawaiʻi: [PBS Hawaiʻi, "Steamed or Baked? Why Locals Love Manapua"](https://www.pbs.org/video/steamed-or-baked-why-locals-love-manapua-n11opa)
    (this is why the card is Reported, not Documented)
  - Kuala Lumpur: [Wen Wei & Danny Wong Tze Ken (2020), Journal of Chinese Literature and Culture](https://ejournal.um.edu.my/index.php/JCLC/article/view/28226)
- [ ] **Wave 2, 1984–1997 (Reported).** "335,646 Hongkongers moved to Canada between 1984 and 1997, according
  to the Canadian International Council (reported by Reuters)."
  [Reuters, in the Taipei Times, 12 Feb 2021](https://www.taipeitimes.com/News/world/archives/2021/02/12/2003752184)
- [ ] **Wave 3, 2021– (Documented).** "189,347 BN(O) visas granted from outside the UK between the opening of
  the route in January 2021 and September 2026."
  [UK Home Office, immigration statistics, year ending September 2026](https://www.gov.uk/government/statistics/immigration-system-statistics-year-ending-september-2026/how-many-people-come-to-the-uk-via-safe-and-legal-humanitarian-routes)

## Recipe Lab (`/lab/`)

`src/components/lab/lab-copy.ts`

Shared sources:
[EdUHK food01 (PDF)](https://eduhk.hk/chineseculture/content/hkculture/tm/food/food01.pdf) ·
[EdUHK food03 (PDF)](https://www.eduhk.hk/chineseculture/content/hkculture/tm/food/food03.pdf) ·
[MICHELIN 2020, 哪一個部位的叉燒最美味？](https://guide.michelin.com/mo/zh_HK/article/dining-out/cantonese-bbq-pork-char-siu)

**The door and the table**

- [ ] **Door, "Today's lunch" board (Documented).** "Cha chaan tengs often post the day's lunch (是日午餐)
  outside the door." EdUHK food03.
- [ ] **Table 13, the menu under the glass (Documented).** "In cha chaan tengs the menu often sits under the
  glass on the table." EdUHK food03, citing 張展鴻《公路上的廚師》(2009). See also:
  [Wikipedia, Cha chaan teng](https://en.wikipedia.org/wiki/Cha_chaan_teng),
  [MICHELIN 2025, 經典到創新](https://guide.michelin.com/hk/zh_HK/article/features/evolution-of-cha-chaan-teng-hong-kong-s-iconic-dishes-and-local-dining-culture).
- [ ] **Sharing a table, 搭枱 (Documented).** "搭枱 (daap3 toi2) means sharing a table with strangers."
  [words.hk: 搭枱](https://words.hk/zidin/搭枱)

**"Why?" cards on the questions**

- [ ] **Cut, four kinds (Reported).** "One Hong Kong roast-meat shop sells four kinds of char siu, 半肥瘦
  (half fat, half lean), 爽叉, 肥叉 (fatty) and 瘦叉 (lean), and gives each one a house name of its own."
  [HK01, 叉燒推介13間2026 (Dec 2025)](https://www.hk01.com/%E9%A3%9F%E7%8E%A9%E8%B2%B7/60304081)
  (the shop is 新桂香燒臘)
- [ ] **Cut, pork collar (Reported).** "Almost every Hong Kong roast-meat chef uses pork collar (脢頭). In
  Singapore and Malaysia, Cantonese roast-meat shops also sell a leaner cut called 不見天." MICHELIN 2020.
- [ ] **Glaze (Reported).** "Glazing, with maltose or honey, and a last turn in the oven gives char siu its
  shine and its charred edges (燶邊)." MICHELIN 2020.
- [ ] **Glaze, 燶 (Documented).** "燶 (nung1) means burnt." [words.hk: 燶](https://words.hk/zidin/燶)

**Read-back, serve and bill**

- [ ] **Read-back, the slip under the glass (Reported, single source).** "Some cha chaan tengs tuck the
  handwritten order slip under the table glass."
  [HONGKONGUIDE, 6+ Tiny Things to define a Classic Cha Chaan Tang (2020)](https://www.hongkonguide.com/single-post/6-tiny-things-to-define-a-classic-cha-chaan-tang)
- [ ] **Serve, 伙記，埋單！ (Documented).** "伙記，埋單！ is how you ask for the bill; the words.hk dictionary
  gives it as an example of 埋單 (maai4 daan1)." [words.hk: 埋單](https://words.hk/zidin/埋單)
- [ ] **Bill, 斬料 (Documented).** "斬料 (zaam2 liu2) means going out to buy roast meat."
  [words.hk: 斬料](https://words.hk/zidin/斬料)

**The marks on the slip and the bill** (all EdUHK food01)

- [ ] **× for char siu (Documented).** "The writer 魯金 recorded it as the mark restaurant staff wrote for 叉燒
  (char siu) on orders." EdUHK food01, citing 魯金《港人生活望後鏡》(1991).
- [ ] **Waiters' nicknames (Documented).** "Waiters used to call char siu 加碼 and a bowl of plain rice 靚仔."
  EdUHK food01, citing 吳昊《飲食香江》(2001).
- [ ] *Not shown on the site at the moment, check only if they come back:* 反 for 飯 (rice) and 南 for 腩
  (belly), both EdUHK food01 citing 魯金 (1991). `MARKS.fan` and `MARKS.naam` in lab-copy.ts.
