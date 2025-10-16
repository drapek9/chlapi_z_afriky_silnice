const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Povolit CORS pro všechny domény (můžeš omezit na konkrétní domény)
app.use(cors());

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.get('/get_road_priorities_for_repair', async (req, res) => {
  try {
    const response = await fetch(
      'https://chlapi-z-afriky-silnice-backend.onrender.com/get_road_priorities_for_repair',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      }
    );

    const text = await response.text();

    try {
      const data = JSON.parse(text);
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Externí API nevrací JSON', raw: text });
    }

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => console.log(`Server běží na http://localhost:${PORT}`));
