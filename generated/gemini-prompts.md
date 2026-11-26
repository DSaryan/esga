# Gemini prompts: Ballroom 1, 27 photos

## Kaise karna hai

**Sabse zaroori rule:** hall har photo mein same dikhna chahiye. Isliye sirf Step 1 ki photos reference photo se nayi banengi. Baaki saari photos kisi approved photo ko **edit** karke banengi.

Har photo ke liye:
1. Gemini app mein **naya chat** kholo. Model **Pro** chuno aur "Create image" on karo.
2. Jo photo "Upload karo" mein likhi hai, wo attach karo. Upload hamesha **full size** file karo.
3. Prompt copy-paste karke bhejo.
4. Result achha hai to **full size** download karo. Phir use diye gaye naam se yahan save karo: `/Users/aryansharma/developer/esga/generated/360/`
5. Result kharab hai (hall badal gaya, ginti bahut galat, ajeeb kursiyan) to dobara generate karo. Kharab photo ko aage edit mat karo.

Agar photo chaudi (wide) nahi aati, to usi chat mein likho:

```text
Make it an ultra-wide 21:9 panorama, same scene, same camera.
```

### Order

| Step | Kya | Photos |
|---|---|---|
| 1 | Base photos, reference se | 5 |
| 2 | Kam guest wali photos, base ko edit karke | 5 |
| 3 | Reception base, Cluster base ko edit karke | 1 |
| 4 | Themes: Cluster aur Reception | 16 |
| | **Total** | **27** |

### Naam ka format

`ballroom-1-<setup>-<guests>-<theme>.jpg`, jaise `ballroom-1-cluster-60-royal-maroon.jpg`

App inhi naamon se photo dhundhega, isliye naam bilkul same rakhna.

### Guest range → kaunsi photo

| Setup | Customer ke guests | Photo |
|---|---|---|
| Theatre | 1–40 / 41–80 / 81–120 | 40 / 80 / 120 |
| Classroom | 1–28 / 29–56 | 28 / 56 |
| U-Shape | 1–35 | 35 |
| Board Room | 1–40 | 40 |
| Cluster | 1–30 / 31–60 | 30 / 60 |
| Reception | 1–40 / 41–80 | 40 / 80 |

---

# STEP 1: Base photos (reference photo se)

Reference photos yahan hain: `/Users/aryansharma/developer/esga/generated/reference/`

## 1. `ballroom-1-theatre-120-standard.jpg`

✅ **Ye ban chuki hai.** Jo wide Theatre photo approve hui thi, usi ko full size mein download karke is naam se save kar do.

Agar dobara banani pade: upload **2-theatre.jpg**

```text
Create a photorealistic ultra-wide 21:9 panorama of this exact hotel ballroom (see the reference photo).

Keep the architecture EXACTLY as in the reference photo: patterned beige-gold carpet with the dark marble border, cream wall panels with crimson inset panels, dark carved wooden pilasters, the coffered ceiling with the carved dark lattice panels and gold cove lighting, the brass chandeliers in a row along the centre, warm wall sconces. At the far end: the low stage with the wide white projection screen and the dark wooden lectern.

Furniture: theatre setup for 120 guests. Straight rows of banquet chairs in fitted BLACK stretch covers, two equal blocks with a central aisle, all facing the stage.

Camera: from the centre-back of the hall at 5 ft eye height, level horizon, the stage exactly in the middle of the image, both side walls visible. Photorealistic architectural photography, warm event lighting, sharp, natural perspective, no fisheye. No people, no text, no logos, no watermark.
```

## 2. `ballroom-1-classroom-56-standard.jpg`

Upload: **3-classroom.jpg**

```text
Create a photorealistic ultra-wide 21:9 panorama of this exact hotel ballroom (see the reference photo).

Keep the architecture EXACTLY as in the reference photo: patterned beige-gold carpet with the dark marble border, cream wall panels with crimson inset panels, dark carved wooden pilasters, the coffered ceiling with the carved dark lattice panels and gold cove lighting, the brass chandeliers in a row along the centre, warm wall sconces. At the far end: the low stage with the wide white projection screen.

Furniture: classroom setup for 56 guests. 7 rows of long tables, 8 seats per row (4 on each side of a central aisle), all facing the stage. Tables have BLACK tablecloths with black pleated skirting. White fitted chair covers. On each table: white notepads, pens, water bottles, glasses and small yellow flower posies, exactly like the reference.

Camera: from the centre-back of the hall at 5 ft eye height, level horizon, the stage exactly in the middle of the image, the central aisle leading to the stage, both side walls visible. Photorealistic architectural photography, warm event lighting, sharp, natural perspective, no fisheye. No people, no text, no logos, no watermark.
```

## 3. `ballroom-1-u-shape-35-standard.jpg`

Upload: **4-u-shape.jpg**

```text
Create a photorealistic ultra-wide 21:9 panorama of this exact hotel ballroom (see the reference photo).

Keep the architecture EXACTLY as in the reference photo: patterned beige-gold carpet with the dark marble border, cream wall panels with crimson inset panels, dark carved wooden pilasters, the coffered ceiling with the carved dark lattice panels and gold cove lighting, the brass chandeliers in a row along the centre, warm wall sconces. At the far end: the low stage with the wide white projection screen.

Furniture: U-shape setup for 35 guests. Tables with white cloths and white pleated skirting arranged in a U, with the open end of the U facing the stage. 35 chairs in white fitted covers, placed only on the OUTSIDE of the U. On the tables: notepads, gooseneck microphones, water bottles, glasses and small pink-and-white flower arrangements, like the reference.

Camera: from the centre-back of the hall at 5 ft eye height, level horizon, the stage exactly in the middle of the image, the whole U visible, both side walls visible. Photorealistic architectural photography, warm event lighting, sharp, natural perspective, no fisheye. No people, no text, no logos, no watermark.
```

## 4. `ballroom-1-board-room-40-standard.jpg`

Upload: **5-board-room.jpg**

```text
Create a photorealistic ultra-wide 21:9 panorama of this exact hotel ballroom (see the reference photo).

Keep the architecture EXACTLY as in the reference photo: patterned beige-gold carpet with the dark marble border, cream wall panels with crimson inset panels, the large carved wooden wall panel, dark carved wooden pilasters, the coffered ceiling with the carved dark lattice panels and gold cove lighting, the brass chandeliers in a row along the centre, warm wall sconces. At the far end: the low stage with the wide white projection screen.

Furniture: board room setup for 40 guests. ONE long continuous closed rectangular conference table in the middle of the hall (no gap in the middle), white cloth with white pleated skirting. 40 chairs in white fitted covers all around it: 17 on each long side and 3 at each end. On the table: notepads, gooseneck microphones, water bottles, glasses and a line of low pink-and-white flower arrangements down the centre.

Camera: from one corner of the hall at 5 ft eye height, level horizon, looking along the length of the table towards the stage, the whole table visible. Photorealistic architectural photography, warm event lighting, sharp, natural perspective, no fisheye. No people, no text, no logos, no watermark.
```

## 5. `ballroom-1-cluster-60-standard.jpg`

Upload: **1-cluster-and-reception-MAIN.jpg**

⭐ **Ye sabse important photo hai.** Aage ki 15 photos isi se banengi, isliye jab tak achhi na aaye, dobara banao.

```text
Create a photorealistic ultra-wide 21:9 panorama of this exact hotel ballroom (see the reference photo).

Keep the architecture EXACTLY as in the reference photo: patterned beige-gold carpet with the dark marble border, cream wall panels with crimson inset panels, dark carved wooden pilasters, the coffered ceiling with the carved dark lattice panels and gold cove lighting, the brass chandeliers in a row along the centre, warm wall sconces. At the far end: the low stage with the wide white projection screen.

Furniture: cluster (banquet) setup for 60 guests. Exactly 10 round tables, spread evenly across the hall in 2 staggered rows of 5, with clear walking space between them. Each table has exactly 6 chairs around it. Standard hotel dressing: floor-length crisp white tablecloths, white fitted chair covers, small yellow flower posies in the centre, water bottles, glasses and folded napkins.

Camera: from the centre-back of the hall at 5 ft eye height, level horizon, the stage exactly in the middle of the image, all 10 tables visible, both side walls visible. Photorealistic architectural photography, warm event lighting, sharp, natural perspective, no fisheye. No people, no text, no logos, no watermark.
```

---

# STEP 2: Kam guest wali photos (base photo ko edit karke)

Ye sab **edit** hain. Jo photo upload karne ko likha hai, wo Step 1 mein bani approved photo hai. `generated/reference` wali photo mat lena.

## 6. `ballroom-1-theatre-80-standard.jpg`

Upload: **ballroom-1-theatre-120-standard.jpg**

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, the chair style and everything else identical.

Only remove chairs so that there are about 80 chairs in total: keep the front rows nearest the stage, remove the back rows nearest the camera, and leave the empty carpet visible where they were. Keep the central aisle and keep both blocks equal.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

## 7. `ballroom-1-theatre-40-standard.jpg`

Upload: **ballroom-1-theatre-120-standard.jpg** (120 wali hi, 80 wali nahi)

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, the chair style and everything else identical.

Only remove chairs so that there are about 40 chairs in total: keep only the front rows nearest the stage, remove all the other rows, and leave the empty carpet visible where they were. Keep the central aisle and keep both blocks equal.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

## 8. `ballroom-1-classroom-28-standard.jpg`

Upload: **ballroom-1-classroom-56-standard.jpg**

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, the table and chair style and everything on the tables identical.

Only remove tables and chairs so that there are about 28 seats in total: keep the rows nearest the stage, remove the back rows nearest the camera together with their chairs, and leave the empty carpet visible where they were. Keep the central aisle.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

## 9. `ballroom-1-cluster-30-standard.jpg`

Upload: **ballroom-1-cluster-60-standard.jpg**

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, the table and chair style and the table decor identical.

Only remove round tables so that exactly 5 round tables remain, each still with exactly 6 chairs (30 seats in total). Keep the tables nearest the stage, remove the ones nearest the camera together with their chairs, and leave the empty carpet visible where they were.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

---

# STEP 3: Reception base (Cluster base ko edit karke)

Reception ko Cluster wali photo se banana hai, taaki hall bilkul same rahe.

## 10. `ballroom-1-reception-80-standard.jpg`

Upload: **ballroom-1-cluster-60-standard.jpg**

```text
Edit this exact photo. Keep the room, the walls, the carpet, the ceiling, the chandeliers, the stage, the camera angle and the lighting identical.

Change the furniture to a standing cocktail reception for 80 guests: remove ALL the round dining tables and ALL the chairs. In their place put about 12 tall round cocktail tables (bar height, about 3.5 ft) spread evenly across the hall, each with floor-length white linen tied at the waist and a small yellow flower posy on top. Add one long bar counter with white linen along the right side wall, with glasses neatly arranged on it. Leave plenty of open carpet for guests to stand and move.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

## 11. `ballroom-1-reception-40-standard.jpg`

Upload: **ballroom-1-reception-80-standard.jpg**

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, the cocktail table style and the bar counter identical.

Only remove cocktail tables so that exactly 6 tall cocktail tables remain, grouped in the half of the hall nearest the stage. Leave the empty carpet visible where the others were. Keep the bar counter.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

---

# STEP 4: Themes (Cluster aur Reception)

Har theme ke liye 4 photos: Cluster 60, Cluster 30, Reception 80, Reception 40. Har photo **usi guest count wali standard** photo se banegi. Example: Cluster 30 Royal Maroon banane ke liye `ballroom-1-cluster-30-standard.jpg` upload karna hai.

Har prompt mein ginti fix likhi hai, taaki theme badalte waqt Gemini tables add ya remove na kare.

## Cluster themes

Har theme ka prompt **do baar** use hoga:

| Upload karo | Save karo |
|---|---|
| `ballroom-1-cluster-60-standard.jpg` | `ballroom-1-cluster-60-<theme>.jpg` |
| `ballroom-1-cluster-30-standard.jpg` | `ballroom-1-cluster-30-<theme>.jpg` |

### 12–13. Ivory & Gold → `ballroom-1-cluster-60-ivory-gold.jpg`, `ballroom-1-cluster-30-ivory-gold.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every table and chair identical. Do not add or remove any table or chair.

Only change the decor to an Ivory & Gold theme: ivory floor-length tablecloths, gold charger plates at every seat, ivory chair covers with thin gold sashes, and in the centre of every table a tall slender gold stand holding a lush arrangement of white roses and white hydrangeas, with small votive candles around its base. Elegant, luxurious, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

### 14–15. Royal Maroon → `ballroom-1-cluster-60-royal-maroon.jpg`, `ballroom-1-cluster-30-royal-maroon.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every table and chair identical. Do not add or remove any table or chair.

Only change the decor to a Royal Maroon theme: deep maroon floor-length tablecloths with a metallic gold runner across each table, white chair covers with maroon satin sashes tied in a bow at the back, gold charger plates, and in the centre of every table a tall gold stand with a dense arrangement of deep crimson roses. Rich, regal, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

### 16–17. Pastel Floral → `ballroom-1-cluster-60-pastel-floral.jpg`, `ballroom-1-cluster-30-pastel-floral.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every table and chair identical. Do not add or remove any table or chair.

Only change the decor to a Pastel Floral theme: soft blush-pink floor-length tablecloths, white chair covers with blush chiffon sashes, and in the centre of every table a low lush round arrangement of blush, peach and cream roses with soft eucalyptus leaves, with small glass votive candles. Soft, romantic, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

### 18–19. Marigold Festive → `ballroom-1-cluster-60-marigold-festive.jpg`, `ballroom-1-cluster-30-marigold-festive.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every table and chair identical. Do not add or remove any table or chair.

Only change the decor to a Marigold Festive Indian theme: saffron and marigold-yellow floor-length tablecloths, white chair covers with saffron sashes, and in the centre of every table a brass urli bowl with floating marigold and rose petals surrounded by small lit clay diyas. Add strings of fresh orange-and-yellow marigold garlands hanging along the side walls between the pilasters. Festive, warm, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

## Reception themes

Har theme ka prompt **do baar** use hoga:

| Upload karo | Save karo |
|---|---|
| `ballroom-1-reception-80-standard.jpg` | `ballroom-1-reception-80-<theme>.jpg` |
| `ballroom-1-reception-40-standard.jpg` | `ballroom-1-reception-40-<theme>.jpg` |

### 20–21. Ivory & Gold → `ballroom-1-reception-80-ivory-gold.jpg`, `ballroom-1-reception-40-ivory-gold.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every cocktail table and the bar counter identical. Do not add or remove any table.

Only change the decor to an Ivory & Gold theme: ivory floor-length linen on every cocktail table tied with a gold sash, a small gold vase of white roses on each table, ivory linen with a gold trim on the bar counter, and a few tall gold stands with large white rose and hydrangea arrangements placed along the walls. Elegant, luxurious, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

### 22–23. Royal Maroon → `ballroom-1-reception-80-royal-maroon.jpg`, `ballroom-1-reception-40-royal-maroon.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every cocktail table and the bar counter identical. Do not add or remove any table.

Only change the decor to a Royal Maroon theme: deep maroon floor-length linen on every cocktail table tied with a metallic gold sash, a small gold vase of crimson roses on each table, maroon linen with a gold trim on the bar counter, and a few tall gold stands with large crimson rose arrangements placed along the walls. Rich, regal, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

### 24–25. Pastel Floral → `ballroom-1-reception-80-pastel-floral.jpg`, `ballroom-1-reception-40-pastel-floral.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every cocktail table and the bar counter identical. Do not add or remove any table.

Only change the decor to a Pastel Floral theme: soft blush-pink floor-length linen on every cocktail table tied with a blush chiffon sash, a small low arrangement of blush, peach and cream roses with eucalyptus on each table, blush linen on the bar counter, and a few large pastel flower arrangements on pedestals along the walls. Soft, romantic, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

### 26–27. Marigold Festive → `ballroom-1-reception-80-marigold-festive.jpg`, `ballroom-1-reception-40-marigold-festive.jpg`

```text
Edit this exact photo. Keep the room, the camera angle, the lighting, and the exact number and position of every cocktail table and the bar counter identical. Do not add or remove any table.

Only change the decor to a Marigold Festive Indian theme: saffron and marigold-yellow floor-length linen on every cocktail table, a small brass urli with floating marigold petals and a lit diya on each table, saffron linen on the bar counter with a marigold garland along its front edge, and strings of fresh orange-and-yellow marigold garlands hanging along the side walls between the pilasters. Festive, warm, realistic real flowers.

Keep the same ultra-wide 21:9 framing. No people, no text, no watermark.
```

---

## Checklist (27)

- [ ] 1 theatre-120-standard
- [ ] 2 classroom-56-standard
- [ ] 3 u-shape-35-standard
- [ ] 4 board-room-40-standard
- [ ] 5 cluster-60-standard
- [ ] 6 theatre-80-standard
- [ ] 7 theatre-40-standard
- [ ] 8 classroom-28-standard
- [ ] 9 cluster-30-standard
- [ ] 10 reception-80-standard
- [ ] 11 reception-40-standard
- [ ] 12–19 cluster themes (60 + 30 × ivory-gold, royal-maroon, pastel-floral, marigold-festive)
- [ ] 20–27 reception themes (80 + 40 × ivory-gold, royal-maroon, pastel-floral, marigold-festive)

Saari photos `generated/360/` mein, full size, upar diye naam se. Har photo ko "Representative image (approx. guests)" label ke saath dikhaya jayega.
