let roadData;

let loadRoadData = async () => {
    try {
        console.log('Načítám data z API...');
        const response = await fetch(
          'https://chlapi-z-afriky-silnice-backend.onrender.com/get_road_priorities_for_repair',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
          }
        );
    
        const text = await response.text();
        console.log('Raw response:', text);
    
        try {
          const parsedData = JSON.parse(text);
          console.log('Parsed data:', parsedData);
          console.log('Parsed data type:', typeof parsedData);
          console.log('Parsed data keys:', Object.keys(parsedData || {}));
          
          // Extract data from the response object
          if (parsedData && parsedData.data && Array.isArray(parsedData.data)) {
            roadData = parsedData.data;
          } else if (Array.isArray(parsedData)) {
            roadData = parsedData;
          } else {
            console.error('API data nemá očekávanou strukturu:', parsedData);
            roadData = [
              {
                id: 1,
                geometry: [[15.7532249185336,50.2611670926284],[15.7539272528352,50.2608036931095]],
                ozn_sil_usek: "I/35.01",
                ozn_kat: "Rychlostní silnice",
                ozn_trida: "Třída 1",
                priority_score: 8,
                stav_sil: "střední"
              }
            ];
          }
        } catch {
          console.error('Externí API nevrací JSON', text);
          // Use fallback data if API fails
          roadData = [
            {
              id: 1,
              geometry: [[15.7532249185336,50.2611670926284],[15.7539272528352,50.2608036931095]],
              ozn_sil: "I/35",
              ozn_kat: "Rychlostní silnice",
              ozn_trida: "Třída 1",
              priority_score: 8,
              stav_sil: "střední"
            }
          ];
        }
    
      } catch (error) {
        console.error('Chyba při fetchi:', error);
        // Use fallback data if API fails
        roadData = [
          {
            id: 1,
            geometry: [[15.7532249185336,50.2611670926284],[15.7539272528352,50.2608036931095]],
            ozn_sil: "I/35",
            ozn_kat: "Rychlostní silnice",
            ozn_trida: "Třída 1",
            priority_score: 8,
            stav_sil: "střední"
          }
        ];
      }
      
      // Initialize everything after data is loaded
      initializeApp();
}

// Function to initialize the entire app
function initializeApp() {
    console.log('Inicializuji aplikaci s daty:', roadData);
    
    // Validate that roadData is an array
    if (!Array.isArray(roadData)) {
        console.error('roadData není pole:', roadData);
        return;
    }
    
    // Initialize map
    initMap();
    
    // Set initial sort to priority and populate data
    currentSort = 'priority';
    sortDirection = 'asc';
    sortRoadData('priority');
    
    // Set up sort buttons
    document.querySelectorAll('.sort-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const sortBy = this.getAttribute('data-sort');
            sortRoadData(sortBy);
        });
    });
    
    // Hide loading animation after everything is loaded
    hideLoadingAnimation();
}

// Function to hide loading animation
function hideLoadingAnimation() {
    const loadingBar = document.querySelector('.loading-bar');
    if (loadingBar) {
        loadingBar.style.display = 'none';
    }
}

// Initialize map
let map;
let roadLayers = [];
let selectedRoad = null;

// Function to convert priority_score (1-10) to priority level
function getPriorityLevel(priorityScore) {
    
    if (priorityScore === null || priorityScore === undefined) {
        console.warn('priorityScore is null/undefined, using low priority');
        return 'low';
    }
    
    if (priorityScore >= 8) return 'high';
    if (priorityScore >= 5) return 'medium';
    return 'low';
}

function initMap() {
    // Center on Královéhradecký kraj - adjusted for better view of road ID 1
    map = L.map('map').setView([50.258, 15.757], 12);

    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
    }).addTo(map);


    // Add roads to map
    addRoadsToMap();
}

// Function to normalize coordinates to [lat, lng] format
function normalizeCoordinates(coordinates) {
    // Validate coordinates parameter
    if (!coordinates || !Array.isArray(coordinates)) {
        console.error('Invalid coordinates:', coordinates);
        return [];
    }
    
    return coordinates.map(coord => {
        // Validate individual coordinate
        if (!coord || !Array.isArray(coord) || coord.length < 2) {
            console.error('Invalid coordinate:', coord);
            return [0, 0]; // Default fallback coordinate
        }
        
        const [first, second] = coord;
        
        // Check if first coordinate looks like longitude (typically larger values for Czech Republic)
        // Czech longitude is around 12-18, latitude is around 48-51
        if (first > 12 && first < 18 && second > 48 && second < 51) {
            // Format is [lng, lat] - swap to [lat, lng]
            return [second, first];
        } else {
            // Format is already [lat, lng]
            return [first, second];
        }
    });
}

// Function to interpolate points for smoother road rendering
function interpolatePoints(coordinates, step = 0.0001) {
    // First normalize coordinates to ensure correct format
    const normalizedCoords = normalizeCoordinates(coordinates);
    const interpolated = [];
    
    for (let i = 0; i < normalizedCoords.length - 1; i++) {
        const [lat1, lng1] = normalizedCoords[i];
        const [lat2, lng2] = normalizedCoords[i + 1];
        
        // Add original point
        interpolated.push([lat1, lng1]);
        
        // Calculate distance
        const latDiff = lat2 - lat1;
        const lngDiff = lng2 - lng1;
        const distance = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);
        
        // If distance is large enough, add interpolated points
        if (distance > step) {
            const steps = Math.ceil(distance / step);
            for (let j = 1; j < steps; j++) {
                const ratio = j / steps;
                const interpLat = lat1 + latDiff * ratio;
                const interpLng = lng1 + lngDiff * ratio;
                interpolated.push([interpLat, interpLng]);
            }
        }
    }
    
    // Add last point
    interpolated.push(normalizedCoords[normalizedCoords.length - 1]);
    return interpolated;
}

function addRoadsToMap() {
    
    roadData.forEach((road, index) => {
        
        // Validate road data
        if (!road || !road.geometry) {
            console.error('Invalid road data at index', index, ':', road);
            return; // Skip this road
        }
        
        // Generate ID if missing
        if (!road.id) {
            road.id = index + 1; // Use index + 1 as ID
        }
        
        // Convert priority_score to priority level
        const priority = getPriorityLevel(road.priority_score);
        const color = getRoadColor(priority);
        
        // Interpolate points for smoother rendering
        const smoothCoordinates = interpolatePoints(road.geometry, 0.00005);
        
        // Check if we have valid coordinates after interpolation
        if (!smoothCoordinates || smoothCoordinates.length === 0) {
            console.error('No valid coordinates for road:', road.name);
            return; // Skip this road
        }
        
        const roadLayer = L.polyline(smoothCoordinates, {
            color: color,
            weight: 6,
            opacity: 0.7,
            className: `road-${road.id}`,
            smoothFactor: 1.0
        }).addTo(map);
        
        // Hide road initially
        roadLayer.setStyle({ opacity: 0 });

        // Add hover effects on map
        roadLayer.on('mouseover', function() {
            roadLayer.setStyle({ opacity: 0.7 });
        });

        roadLayer.on('mouseout', function() {
            if (selectedRoad !== road.id) {
                roadLayer.setStyle({ opacity: 0 });
            }
        });

        roadLayer.on('click', function() {
            selectRoad(road.id);
        });

        roadLayers[road.id] = roadLayer;
    });
}

function getRoadColor(priority) {
    switch(priority) {
        case 'high': return '#e74c3c';
        case 'medium': return '#f39c12';
        case 'low': return '#27ae60';
        default: return '#3498db';
    }
}

function selectRoad(roadId) {
    // Reset previous selection
    if (selectedRoad && selectedRoad !== roadId) {
        roadLayers[selectedRoad].setStyle({
            weight: 6,
            opacity: 0
        });
    }

    // Set new selection
    selectedRoad = roadId;
    const road = roadData.find(r => r.id === roadId);
    
    roadLayers[roadId].setStyle({
        weight: 10,
        opacity: 1
    });

    // Fit map view to show the entire road (using normalized coordinates)
    const normalizedCoords = normalizeCoordinates(road.geometry);
    const roadBounds = L.latLngBounds(normalizedCoords);
    map.fitBounds(roadBounds, { padding: [20, 20] });
    
    // Highlight corresponding road item
    highlightRoadItem(roadId);
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('cs-CZ');
}

// Road data management
function populateRoadData() {
    const container = document.getElementById('roadDataContainer');
    if (!container) {
        console.error('Container roadDataContainer not found');
        return;
    }
    
    container.innerHTML = '';

    roadData.forEach((road, index) => {
        
        // Validate road data
        if (!road) {
            console.error('Road is null/undefined at index', index);
            return; // Skip this road
        }
        
        // Generate ID if missing
        if (!road.id) {
            road.id = index + 1; // Use index + 1 as ID
            console.log(`Generated ID ${road.id} for road at index ${index}`);
        }
        
        // Convert priority_score to priority level
        const priority = getPriorityLevel(road.priority_score);
        
        // Create road name from ozn_sil_usek
        let roadName = 'Neznámá silnice';
        if (road.ozn_sil_usek) {
            // Check if ozn_sil_usek contains a dot (format XXX.YY)
            if (road.ozn_sil_usek.includes('.')) {
                const parts = road.ozn_sil_usek.split('.');
                const roadNumber = parts[0];
                const section = parts[1];
                roadName = `Silnice ${roadNumber}, úsek ${section}`;
            } else {
                // If no dot, use original format
                roadName = `Silnice ${road.ozn_sil_usek}`;
            }
        }
        
        const roadElement = document.createElement('div');
        roadElement.className = `road-item ${priority}-priority`;
        roadElement.setAttribute('data-road-id', road.id);
        roadElement.setAttribute('data-condition', road.stav_sil || 'neznámý');
        
        roadElement.innerHTML = `
            <div class="road-header">
                <div class="road-name">${roadName}</div>
                <div class="road-priority priority-${priority}">
                    ${priority === 'high' ? 'Vysoká' : priority === 'medium' ? 'Střední' : 'Nízká'} (${road.priority_score || 'N/A'})
                </div>
            </div>
            <div class="road-details">
                <div class="detail-item">
                    <span class="detail-icon">🛣️</span>
                    Kategorie: ${road.ozn_kat || 'Neznámá'}
                </div>
                <div class="detail-item">
                    <span class="detail-icon">🏷️</span>
                    Třída: ${road.ozn_trida || 'Neznámá'}
                </div>
                <div class="detail-item">
                    <span class="detail-icon">🛠️</span>
                    Stav: ${road.stav_sil || 'Neznámý'}
                </div>
            </div>
        `;

        // Add hover effects
        roadElement.addEventListener('mouseenter', () => {
            roadLayers[road.id].setStyle({
                weight: 8,
                opacity: 0.9
            });
        });

        roadElement.addEventListener('mouseleave', () => {
            if (selectedRoad !== road.id) {
                roadLayers[road.id].setStyle({
                    opacity: 0
                });
            }
        });

        roadElement.addEventListener('click', () => {
            selectRoad(road.id);
        });

        container.appendChild(roadElement);
    });
}

function highlightRoadItem(roadId) {
    // Remove selected class from all road items
    document.querySelectorAll('.road-item').forEach(item => {
        item.classList.remove('selected');
    });
    
    // Find and highlight the selected road item
    const selectedItem = document.querySelector(`[data-road-id="${roadId}"]`);
    if (selectedItem) {
        selectedItem.classList.add('selected');
        
        // Scroll the data container to show the selected item
        const dataContainer = document.getElementById('roadDataContainer');
        if (dataContainer) {
            // Use scrollIntoView for better compatibility
            selectedItem.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
                inline: 'nearest'
            });
        }
        
        console.log(`Highlighted road ${roadId} in menu`); // Debug log
    } else {
        console.log(`Road item with ID ${roadId} not found`); // Debug log
    }
}


// Sorting functionality
let currentSort = 'priority';
let sortDirection = 'asc';

function sortRoadData(sortBy) {
    // Toggle direction if clicking the same sort button
    if (currentSort === sortBy) {
        sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        currentSort = sortBy;
        sortDirection = 'asc';
    }
    
    // Sort the roadData array
    roadData.sort((a, b) => {
        let aValue, bValue;
        
        switch(sortBy) {
            case 'priority':
                // Sort by priority_score (higher score = higher priority)
                aValue = a.priority_score || 0;
                bValue = b.priority_score || 0;
                break;
            case 'condition':
                const conditionOrder = { 
                    'výborný': 6, 
                    'vyhovující': 5, 
                    'dobrý': 4, 
                    'střední': 3, 
                    'nevyhovující': 2, 
                    'havarijní': 1, 
                    'SUPER havarijní': 0 
                };
                aValue = conditionOrder[a.stav_sil] || 0;
                bValue = conditionOrder[b.stav_sil] || 0;
                break;
            case 'kategorie':
                aValue = a.ozn_kat || '';
                bValue = b.ozn_kat || '';
                break;
            case 'oznaceni_tridy':
                const tridaOrder = { 'Třída 1': 3, 'Třída 2': 2, 'Třída 3': 1 };
                aValue = tridaOrder[a.ozn_trida] || 0;
                bValue = tridaOrder[b.ozn_trida] || 0;
                break;
            default:
                return 0;
        }
        
        if (sortDirection === 'asc') {
            return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
        } else {
            return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
        }
    });
    
    // Update button states
    updateSortButtons();
    
    // Repopulate the road data
    populateRoadData();
}

function updateSortButtons() {
    // Remove active class from all buttons
    document.querySelectorAll('.sort-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Add active class to current sort button
    const activeBtn = document.querySelector(`[data-sort="${currentSort}"]`);
    if (activeBtn) {
        activeBtn.classList.add('active');
        
        // Add sort direction indicator
        const indicator = sortDirection === 'asc' ? ' ↑' : ' ↓';
        const originalText = activeBtn.textContent.replace(/ [↑↓]/, '');
        activeBtn.textContent = originalText + indicator;
    }
    
    // Remove indicators from other buttons
    document.querySelectorAll('.sort-btn:not(.active)').forEach(btn => {
        btn.textContent = btn.textContent.replace(/ [↑↓]/, '');
    });
}

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Load road data first, then initialize the app
    loadRoadData();
});