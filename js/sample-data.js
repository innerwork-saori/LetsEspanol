// 試用資料。{{今天}}、{{昨天}} 等日期會在載入時換成實際日期。
(function (root) {
  'use strict';

  const homework = `---
日期: {{今天}}
種類: 範例
主題: 街角的酒吧
程度: A2
狀態: 未開始
---

# En el bar de la esquina

跟朋友去酒吧，找位子、點餐、結帳。

## 單字

### la caña
- 意思: 小杯生啤酒
- 例句: Ponme una caña, por favor.
- 例句翻譯: 請給我一杯生啤酒。

### la ración
- 意思: 一大盤（多人分食的份量）
- 例句: Pedimos una ración de calamares para compartir.
- 例句翻譯: 我們點一大盤炸魷魚一起吃。

### la cuenta
- 意思: 帳單
- 例句: ¿Nos traes la cuenta, por favor?
- 例句翻譯: 可以幫我們拿帳單來嗎？

### la terraza
- 意思: 露天座位區
- 例句: ¿Hay sitio en la terraza?
- 例句翻譯: 露天座位還有位子嗎？

### el camarero
- 意思: 服務生（女性是 la camarera）
- 例句: El camarero nos ha recomendado la tortilla.
- 例句翻譯: 服務生推薦我們點烘蛋。

## 動詞

### pedir
- 意思: 點（餐）、請求
- 重點: 字根的 e 變成 i，只有 nosotros 和 vosotros 不變。
- 現在式: pido / pides / pide / pedimos / pedís / piden
- 例句: ¿Pedimos algo de picar?
- 例句翻譯: 我們要不要點些小東西吃？

## 變化表

### pedir
- 現在完成式: he pedido / has pedido / ha pedido / hemos pedido / habéis pedido / han pedido
- 簡單過去式: pedí / pediste / pidió / pedimos / pedisteis / pidieron
- 過去未完成式: pedía / pedías / pedía / pedíamos / pedíais / pedían

### hablar
- 現在式: hablo / hablas / habla / hablamos / habláis / hablan
- 現在完成式: he hablado / has hablado / ha hablado / hemos hablado / habéis hablado / han hablado
- 簡單過去式: hablé / hablaste / habló / hablamos / hablasteis / hablaron
- 過去未完成式: hablaba / hablabas / hablaba / hablábamos / hablabais / hablaban

### tener
- 現在式: tengo / tienes / tiene / tenemos / tenéis / tienen
- 現在完成式: he tenido / has tenido / ha tenido / hemos tenido / habéis tenido / han tenido
- 簡單過去式: tuve / tuviste / tuvo / tuvimos / tuvisteis / tuvieron
- 過去未完成式: tenía / tenías / tenía / teníamos / teníais / tenían

### ir
- 現在式: voy / vas / va / vamos / vais / van
- 現在完成式: he ido / has ido / ha ido / hemos ido / habéis ido / han ido
- 簡單過去式: fui / fuiste / fue / fuimos / fuisteis / fueron
- 過去未完成式: iba / ibas / iba / íbamos / ibais / iban

## 閱讀

### Un mensaje de Lucía
- 內文: ¡Hola, chicos! Esta tarde he pasado por el bar nuevo de la esquina y me ha encantado. Tiene una terraza pequeña, pero muy tranquila, y el camarero es majísimo. He pedido una caña y una tapa de tortilla, y la cuenta ha sido de solo cuatro euros. | ¿Os apetece ir el viernes? Podemos quedar a las nueve y compartir una ración de calamares. Pablo llega un poco más tarde, porque sale del trabajo a las nueve y media. ¿Quién se apunta?
- 翻譯: 嗨，大家！今天下午我去了街角新開的酒吧，超喜歡。露天座位區不大，但很安靜，服務生人超好。我點了一小杯啤酒和一份烘蛋小菜，帳單才四歐元。 | 你們星期五想去嗎？我們可以約九點，一起分一大盤炸魷魚。Pablo 會晚一點到，因為他九點半才下班。誰要來？

## 題目

### 1
- 類型: 填空
- 區塊: 複習
- 來源: el móvil
- 題目: Me dejé el ___ en casa y no pude llamarte.
- 提示: 手機
- 答案: móvil
- 解說: 西班牙說 móvil，拉丁美洲多半說 celular。

### 2
- 類型: 選擇
- 區塊: 複習
- 來源: vale
- 題目: —¿Quedamos a las ocho? —___, nos vemos allí.
- 提示: 好，沒問題
- 選項: Vale / Ojalá / Todavía
- 答案: Vale
- 解說: vale 是西班牙人整天掛在嘴邊的「好」。

### 3
- 類型: 動詞變化
- 區塊: 複習
- 來源: hablar
- 時態: 簡單過去式
- 題目: Ayer ___ con la vecina del tercero.
- 提示: yo, hablar
- 答案: hablé
- 解說: hablé 是「我說了」；少了重音的 hable 是虛擬式，意思不同。

### 4
- 類型: 填空
- 區塊: 複習
- 來源: el coche
- 題目: Voy al trabajo en ___ porque el metro me queda lejos.
- 提示: 汽車
- 答案: coche
- 解說: 西班牙說 coche，拉丁美洲常說 carro 或 auto。

### 5
- 類型: 動詞變化
- 區塊: 複習
- 來源: tener
- 時態: 現在式
- 題目: ¿Vosotros ___ hambre?
- 提示: vosotros, tener
- 答案: tenéis
- 解說: vosotros 的 -er 動詞結尾是 -éis。

### 6
- 類型: 動詞變化
- 區塊: 複習
- 來源: ir
- 時態: 現在完成式
- 題目: Esta mañana ___ al mercado.
- 提示: nosotros, ir
- 答案: hemos ido
- 解說: 在西班牙，今天發生的事通常用現在完成式：haber + ido。

### 7
- 類型: 選擇
- 區塊: 新內容
- 來源: la cuenta
- 題目: Ya hemos terminado. ¿Nos traes la ___, por favor?
- 選項: cuenta / caña / terraza
- 答案: cuenta
- 解說: 吃完要結帳，請服務生拿 la cuenta。

### 8
- 類型: 填空
- 區塊: 新內容
- 來源: la terraza
- 題目: Hace sol. ¿Nos sentamos en la ___?
- 提示: 露天座位區
- 答案: terraza

### 9
- 類型: 動詞變化
- 區塊: 新內容
- 來源: pedir
- 時態: 現在式
- 題目: Yo siempre ___ una caña.
- 提示: yo, pedir
- 答案: pido
- 解說: yo 的字根 e 變 i。

### 10
- 類型: 動詞變化
- 區塊: 新內容
- 來源: pedir
- 時態: 現在式
- 題目: ¿Vosotros ___ una ración o dos?
- 提示: vosotros, pedir
- 答案: pedís
- 解說: vosotros 的字根不變，結尾是 -ís。

### 11
- 類型: 填空
- 區塊: 新內容
- 來源: la ración
- 題目: Somos cuatro, así que pedimos una ___ de croquetas para compartir.
- 提示: 一大盤，多人分食
- 答案: ración

### 12
- 類型: 造句
- 區塊: 新內容
- 來源: pedir
- 題目: 你和朋友坐在露天座位，用 pedir 寫一句你們要點什麼。
- 答案: Vamos a pedir una ración de calamares y dos cañas.

### 13
- 類型: 選擇
- 區塊: 閱讀
- 題目: ¿Para qué escribe Lucía?
- 選項: Para invitar a sus amigos a un bar / Para quejarse de un camarero / Para contar que tiene un trabajo nuevo
- 答案: Para invitar a sus amigos a un bar
- 解說: 關鍵是「¿Os apetece ir el viernes?」，apetecer 用來問對方想不想。

### 14
- 類型: 選擇
- 區塊: 閱讀
- 題目: ¿Qué le ha parecido el bar a Lucía?
- 選項: Tranquilo y barato / Bonito, pero caro / Grande y con mucho ruido
- 答案: Tranquilo y barato
- 解說: 短文說露天座位很安靜（muy tranquila），而且「solo cuatro euros」表示她覺得便宜。

### 15
- 類型: 選擇
- 區塊: 閱讀
- 題目: ¿Por qué no llega Pablo a las nueve?
- 選項: Porque todavía está trabajando / Porque vive lejos del bar / Porque ha quedado con otra persona
- 答案: Porque todavía está trabajando
- 解說: 他九點半才下班（sale del trabajo a las nueve y media）。

## 口說提示詞

\`\`\`text
請跟我用西班牙文做角色扮演，練習日常對話。

你的角色：馬德里一間街角酒吧的服務生，親切、講話自然。
我的角色：和朋友來喝一杯的客人。
我的程度：A2。

對話規則：
- 用西班牙本土的說法，對我們兩個人說話時用 vosotros。
- 一次只說一到兩句，說完等我回答。
- 我聽不懂時，換成更簡單的西班牙文，不要直接翻成中文。
- 對話中不要一直糾正我，除非真的聽不懂。
- 盡量讓我用到：la caña、la ración、la cuenta、la terraza、pedir。

情境順序：找露天座位、點飲料、點一盤分著吃的東西、結帳。
大約聊 8 輪後結束。

結束後用繁體中文整理：
1. 我說錯的句子、正確說法、一句話說明原因（最多 5 個）
2. 我可以說得更自然的地方（最多 2 個）
3. 對話翻譯：依照順序列出你說過的每一句西班牙文，下一行放繁體中文翻譯，不要省略或只寫大意

準備好了就用西班牙文開始第一句。
\`\`\`
`;

  const yesterdayHomework = `---
日期: {{昨天}}
種類: 範例
主題: 跟鄰居聊天
程度: A2
狀態: 完成
複習已更新: 是
---

# Hablando con la vecina

在樓梯間遇到鄰居，聊聊近況。

## 題目

### 1
- 類型: 動詞變化
- 區塊: 複習
- 來源: tener
- 時態: 現在式
- 題目: ¿Vosotros ___ perro?
- 提示: vosotros, tener
- 答案: tenéis
- 我的答案: teneis
- 結果: 錯

### 2
- 類型: 造句
- 區塊: 新內容
- 來源: hablar
- 題目: 用一句話說你昨天跟誰聊了什麼。
- 答案: Ayer hablé con mi vecina de las obras del edificio.
- 我的答案: Ayer hablé con mi vecina sobre el tiempo y la perra de ella.
- 結果: 待批改
`;

  const feedback = `---
日期: {{昨天}}
程度: A2
---

## 造句

你寫的：Ayer hablé con mi vecina sobre el tiempo y la perra de ella.

更自然的說法：Ayer hablé con mi vecina del tiempo y de su perra.

- 時態用對了，昨天的事用 hablé。
- 「她的狗」直接說 su perra，不用 la perra de ella。

## 今天的重點

tenéis 的重音漏了，今天會再考一次。
`;

  const card = (kind, name, meta) => `---\n類型: ${kind}\n${
    Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n# ${name}\n`;
  const due = (days, right, wrong) => ({ 間隔天數: days, 上次複習: `{{${days}天前}}`, 下次複習: '{{今天}}', 答對: right, 答錯: wrong });

  const files = {
    '作業/{{今天}}.md': homework,
    '作業/{{昨天}}.md': yesterdayHomework,
    '批改/{{昨天}}.md': feedback,
    '單字/el móvil.md': card('單字', 'el móvil', { 意思: '手機', ...due(3, 2, 0) }),
    '單字/vale.md': card('單字', 'vale', { 意思: '好、沒問題', ...due(7, 3, 0) }),
    '單字/el coche.md': card('單字', 'el coche', { 意思: '汽車', ...due(3, 2, 1) }),
    '動詞/hablar.md': card('動詞', 'hablar', { 意思: '說話', ...due(3, 2, 1) }),
    '動詞/tener.md': card('動詞', 'tener', { 意思: '有', ...due(1, 1, 2) }),
    '動詞/ir.md': card('動詞', 'ir', { 意思: '去', ...due(7, 4, 1) }),
  };

  root.SampleData = {
    build(today, addDays) {
      const fill = (s) => s.replace(/\{\{今天\}\}/g, today)
        .replace(/\{\{昨天\}\}/g, addDays(today, -1))
        .replace(/\{\{(\d+)天前\}\}/g, (_, n) => addDays(today, -Number(n)));
      return Object.entries(files).map(([p, t]) => {
        // 作業一天一份，路徑按年月分資料夾
        const path = fill(p).replace(/^作業\/(\d{4})-(\d{2})/, '作業/$1/$2/$1-$2');
        return [path, fill(t)];
      });
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SampleData;
})(typeof window !== 'undefined' ? window : globalThis);
