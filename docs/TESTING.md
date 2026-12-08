# TabKeep Android APK: Tester Guide

Yeh guide TabKeep ka Android APK test karne wale saathiyon ke liye hai. Jo bhi galat lage, screenshot ke saath bataiye.

## 1. Install karna

1. APK file WhatsApp ya Files se apne phone mein download karein.
2. Phone settings mein **Install unknown apps** ON karein (WhatsApp ya Files app ke liye).
3. APK file kholein aur **Install** dabayein.
4. Naya version purane ke upar install hota hai, data nahi jata.
5. Dhyan rahe: app **uninstall** karne ya **Clear data** karne se saara data delete ho jata hai.

## 2. Account aur data

- Sign up karne se is phone par hi local account banta hai. Koi server nahi hai.
- Expenses, khata aur log sheets sirf is phone mein rehte hain.
- Sirf scan ki hui photo parhne ke liye AI (Groq) ko bheji jati hai.

## 3. Log sheet scan karna

Log sheet kholne ke raaste: Home par **Log sheets** card, ya **+** button → **Scan log sheet**, ya Account → Log sheets.

1. **+** → **Scan log sheet** dabayein.
2. Poora sheet frame mein laayein, header (Date, Present, Previous) bhi andar ho.
3. Shutter dabayein (shutter ki awaz nahi aati).
4. Preview par **Rotate**, **Edit** (crop), **Retake** ya **Use photo** chunein.
5. Flash button se **Flash off / Auto / Flash on / Light on** badalein.
6. Scan mein 2–5 second lagte hain. Agar **"AI is busy, retrying…"** dikhe to bas wait karein.
7. Agar **"AI limit reached"** dikhe to ek minute baad **Try again** dabayein. Photo theek hai.
8. Internet na ho to phone par parha jata hai (slow aur kam accurate).

## 4. Review screen check karna

- **Amber** rang = please check karein.
- **Blue** rang = sheet ke rules se khud bhar gaya (Previous = upar wali row ka Present; Difference = Present − Previous).
- Koi bhi cell tap karke edit karein. **Only rows to check** filter use karein.
- **Add next day** se nayi row banayein.
- Columns ka naam badalne ya naye columns ke liye **Columns** editor kholein.
- Sab theek ho to **Save** dabayein.

## 5. Bohat si pages (Scan many pages)

1. Log sheets → **Scan many pages** dabayein.
2. Gallery se (ek baar mein 50 tak) ya photos ek ek karke chunein.
3. App ko khula aur screen on rakhein. Ek page lagbhag 1 minute leta hai.
4. Ek din mein lagbhag 50 pages ki limit hai.

## 6. Export karna

- Sheet kholein → **Download CSV** (pehli baar folder choose karna hoga) ya **Share CSV**.
- Log sheets list se **Export all** bhi use karein.

## 7. Receipt scan karna

**+** → **Scan receipt**. Total wali line frame mein honi chahiye.

## 8. Photo ke liye tips

- Sheet flat rakhein, achi roshni mein.
- Shadow na ho, aur numbers par light na pade.
- Poora table aur header frame mein hon.
- Phone seedha upar rakhein aur steady rakhein.

## Bug report kaise karein

Yeh teen cheezein bhejein:
1. Screenshot
2. Kaunsa page ya photo tha
3. Kya ghalat tha (galat number, row missing, crash)
4. Phone ka model

## Problem ho to

- **"Picture is not clear"**: Flash ON karein ya roshni mein jayein, phone steady rakhein, retake karein.
- **"No table found"**: Poora sheet, header samet, frame mein laayein.
- **"No internet"**: Internet on karein, phir **Try again** dabayein.
- **"AI limit reached"**: Ek minute wait karein, phir **Try again**.
- **App crash ho**: App band karke dobara kholein. Phir bhi ho to report karein.
- **Galat number aaye**: Review screen par theek karke save karein, aur screenshot bhejein.
- **Data gayab lage**: Check karein ke app uninstall ya Clear data to nahi hua.
