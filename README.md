# Bambuk trassa — onlayn server

Bu server o'yin sahifasini beradi va sheriklar xona raqami orqali birga poyga qilishi uchun ularning holatini bir-biriga uzatadi. Ma'lumotlar bazasi kerak emas.

## Kompyuterda sinash

```
npm install
npm start
```

Brauzerda `http://localhost:3000` ni oching. Ikkinchi oynada ham oching: biri "Xona ochish", ikkinchisi xona raqamini kiritib "Qo'shilish".

## Render'ga joylash

1. Shu papkani GitHub repozitoriyga yuklang (public/ papka ichida o'yin fayllari bor).
2. Render'da yangi Web Service yarating va shu repozitoriyni tanlang.
3. Build Command: `npm install`, Start Command: `npm start`, Plan: Free.
4. Tayyor bo'lgach berilgan `https://....onrender.com` manzilni ikkala telefonda oching.

Bepul rejada server 15 daqiqa ishlatilmasa uxlaydi va birinchi ochilishda 30-60 soniya kutiladi.

## Xabarlar (WebSocket, /ws)

- `create` — yangi xona, javob `room` (4 xonali kod)
- `join {code}` — xonaga qo'shilish
- `start {rivals}` — faqat xost, hammaga poyga boshlanadi
- `st` — o'yinchi holati (sekundiga ~12 marta), `fin` — marraga yetdi, `rv` — xost raqib mashinalar holatini yuboradi
