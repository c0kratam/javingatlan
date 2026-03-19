import express from "express";
import db from "./data/db.js";

const PORT = 3300;
const app = express();

app.use(express.json());

app.get("/nagy/:terulet", (req, res) => {
  const terulet = +req.params.terulet;

  const result = db
    .prepare(
      `SELECT 
            i.id,
            i.kozterulet,
            i.hazszam,
            i.lakas,
            IFNULL(SUM(h.hossz * h.szel), 0) as terulet,
            hd.ar
        FROM ingatlan i
        LEFT JOIN helyiseg h ON i.id = h.ingatlanid
        LEFT JOIN hirdetes hd ON i.id = hd.ingatlanid
        GROUP BY i.id
        HAVING terulet >= ?
    `,
    )
    .all(terulet);

  res.status(200).json(result);
});

app.get("/aktivhirdetes", (req, res) => {
  const result = db
    .prepare("SELECT kozterulet, hazszam FROM ingatlan WHERE lakas = 1")
    .all();
  res.status(200).json(result);
});

app.get("/szobaszam/:darab", (req, res) => {
  const darab = +req.params.darab;
  const result = db
    .prepare(
      `
        SELECT i.id, i.kozterulet, i.hazszam, i.lakas, COUNT(h.id) as szobaszam
        FROM ingatlan i
        LEFT JOIN helyiseg h ON i.id = h.ingatlanid
        GROUP BY i.id
        HAVING szobaszam >= ?
    `,
    )
    .all(darab);
  res.status(200).json(result);
});

app.put("/aratmodosit", (req, res) => {
  const { id, ar } = req.body;
  if (ar == null) {
    return res.status(400).json({ message: "Nem megfelelő ár" });
  }
  if (ar < 1) {
    return res.status(400).json({ message: "Túl alacsony ár" });
  }
  const ingatlan = db.prepare(`SELECT * FROM ingatlan WHERE id = ?`).get(id);
  if (!ingatlan) {
    return res.status(404).json({ message: "Nincs ilyen ingatlan" });
  }
  db.prepare("UPDATE hirdetes SET ar = ? WHERE id = ?").run(ar, id);
  res.status(200).json({ message: "Update sikeres" });
});

app.post("/ujhelyiseg", (req, res) => {
  const { ingatlanid, hossz, szel, funkcio } = req.body;
  if (!ingatlanid || !hossz || !szel || !funkcio) {
    return res.status(400).json({ message: "Hiányzó adat" });
  }
  const ingatlan = db
    .prepare(`SELECT * FROM ingatlan WHERE id = ?`)
    .get(ingatlanid);
  if (!ingatlan) {
    return res.status(404).json({ message: "Nincs ilyen ingatlan" });
  }
  if (hossz < 1 || hossz > 20 || szel < 1 || szel > 20) {
    return res.status(400).json({ message: "Érvénytelen méret." });
  }
  const ingatlanok = db
    .prepare("SELECT * FROM helyiseg WHERE ingatlanid = ?")
    .all(ingatlanid);
  let ingatlanterulet = 0;
  ingatlanok.forEach((x) => {
    ingatlanterulet += x.hossz * x.szel;
  });
  if (hossz * szel > ingatlanterulet) {
    return res.status(400).json("A helyiség túl nagy az ingatlanhoz képest.");
  }
  const savedIngatlan = db
    .prepare(
      "INSERT INTO helyiseg (ingatlanid, hossz, szel, funkcio) VALUES (?, ?, ?, ?)",
    )
    .run(ingatlanid, hossz, szel, funkcio);
  res.status(200).json({
    message: "Helyiség sikeresen rögzítve",
    id: savedIngatlan.lastInsertedRowid,
  });
});

app.listen(PORT, () => {
  console.log(`Server runs on http://localhost:${PORT}`);
});
