let funkce = async () =>  {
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
          console.log(data);
        } catch {
          res.status(500).json({ error: 'Externí API nevrací JSON', raw: text });
          console.error('Externí API nevrací JSON', text);
        }
    
      } catch (error) {
        console.error('Chyba při fetchi:', error);
      }
    
}

funkce();