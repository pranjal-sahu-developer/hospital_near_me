import { useEffect, useState } from 'react';
import { signInWithGoogle, auth } from './services/firebase';
import { getCurrentLocation } from './services/geoLocation';
import Map from './components/Map';
import { 
  Button, 
  CircularProgress, 
  Container, 
  Typography, 
  TextField,
  Grid,
  Alert,
  Card,
  CardContent,
  Chip,
  Box,
  InputAdornment
} from '@mui/material';
import axios from 'axios';
import SearchIcon from '@mui/icons-material/Search';
import MedicalServicesIcon from '@mui/icons-material/MedicalServices';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { signOut } from 'firebase/auth';

function App() {
  const [user, setUser] = useState(null);
  const [location, setLocation] = useState(null);
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHospital, setSelectedHospital] = useState(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      console.log("Auth state changed, user:", user ? user.email : "null");
      setUser(user);
      if (user) {
        console.log("User logged in, fetching location and hospitals...");
        fetchLocationAndHospitals();
      }
    });
    return () => unsubscribe();
  }, []);

  const fetchLocationAndHospitals = async (customLocation) => {
    try {
      setLoading(true);
      setError('');
      setSelectedHospital(null);
      
      let position = location;
      if (!customLocation) {
        console.log("Requesting location...");
        try {
          position = await getCurrentLocation();
          console.log("Location obtained:", position);
          setLocation(position);
        } catch (locationError) {
          console.error("Location error:", locationError);
          // If location fails, use a default location (you can change this to a city center)
          const defaultLocation = { lat: 28.6139, lng: 77.2090 }; // Default to New Delhi, India
          position = defaultLocation;
          setLocation(defaultLocation);
          const errorMsg = locationError?.message || locationError?.toString() || "Location access denied";
          setError(`Could not get your location (${errorMsg}). Showing hospitals near default location. Please allow location access for better results.`);
        }
      }

      console.log("Searching hospitals near:", position);
      const hospitals = await searchHospitals(customLocation || position, searchQuery || 'hospital');
      console.log("Found hospitals:", hospitals.length);
      setHospitals(hospitals);
      
    } catch (err) {
      console.error("Fetch error:", err);
      const errorMessage = err.message || err.toString() || "Failed to get location or hospitals";
      setError(errorMessage);
      // Set empty hospitals array on error
      setHospitals([]);
    } finally {
      setLoading(false);
    }
  };

  const searchHospitals = async (position, query = 'hospital') => {
    try {
      console.log("Searching hospitals with params:", { lat: position.lat, lng: position.lng, query });
      
      const response = await axios.get(
        `https://nominatim.openstreetmap.org/search`,
        {
          params: {
            q: query,
            format: 'json',
            lat: position.lat,
            lon: position.lng,
            viewbox: [
              position.lng - 0.1, 
              position.lat - 0.1, 
              position.lng + 0.1, 
              position.lat + 0.1
            ].join(','),
            bounded: 1,
            addressdetails: 1,
            limit: 20
          },
          timeout: 10000 // 10 second timeout
        }
      );

      console.log("OpenStreetMap response:", response.data?.length, "results");

      if (!response.data?.length) {
        // Try a broader search without viewbox
        console.log("No results with viewbox, trying broader search...");
        const broaderResponse = await axios.get(
          `https://nominatim.openstreetmap.org/search`,
          {
            params: {
              q: query,
              format: 'json',
              lat: position.lat,
              lon: position.lng,
              addressdetails: 1,
              limit: 20
            },
            timeout: 10000
          }
        );
        
        if (!broaderResponse.data?.length) {
          throw new Error('No hospitals found in this area. Try searching for a different location.');
        }
        
        const hospitals = broaderResponse.data.map(hospital => ({
          name: hospital.display_name.split(',')[0] || 'Hospital',
          address: hospital.display_name,
          lat: parseFloat(hospital.lat),
          lng: parseFloat(hospital.lon),
          distance: calculateDistance(
            position.lat, 
            position.lng, 
            hospital.lat, 
            hospital.lon
          )
        }));
        
        return hospitals.sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
      }

      const hospitals = response.data.map(hospital => ({
        name: hospital.display_name.split(',')[0] || 'Hospital',
        address: hospital.display_name,
        lat: parseFloat(hospital.lat),
        lng: parseFloat(hospital.lon),
        distance: calculateDistance(
          position.lat, 
          position.lng, 
          hospital.lat, 
          hospital.lon
        )
      }));

      // Sort hospitals by distance (nearest first)
      return hospitals.sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
    } catch (error) {
      console.error("Hospital search failed:", error);
      if (error.response) {
        throw new Error(`Hospital search failed: ${error.response.status} ${error.response.statusText}`);
      } else if (error.request) {
        throw new Error('Network error. Please check your internet connection.');
      } else {
        throw new Error(error.message || 'Failed to search for hospitals');
      }
    }
  };

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return (R * c).toFixed(1);
  };

  const handleManualSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setError('Please enter a search query');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSelectedHospital(null);

      // Get current location first (or use existing)
      let currentLocation = location;
      if (!currentLocation) {
        try {
          currentLocation = await getCurrentLocation();
          setLocation(currentLocation);
        } catch (locationError) {
          // Use default location if current location unavailable
          currentLocation = { lat: 28.6139, lng: 77.2090 };
          setLocation(currentLocation);
        }
      }

      console.log("Searching for hospitals matching:", searchQuery);
      
      // Search for hospitals matching the query near the current location
      const searchQueryWithHospital = `${searchQuery} hospital`;
      const response = await axios.get(
        `https://nominatim.openstreetmap.org/search`,
        {
          params: {
            q: searchQueryWithHospital,
            format: 'json',
            lat: currentLocation.lat,
            lon: currentLocation.lng,
            addressdetails: 1,
            limit: 50 // Get more results to find the nearest match
          },
          timeout: 10000
        }
      );

      if (!response.data?.length) {
        // Try searching without "hospital" keyword
        const fallbackResponse = await axios.get(
          `https://nominatim.openstreetmap.org/search`,
          {
            params: {
              q: searchQuery,
              format: 'json',
              lat: currentLocation.lat,
              lon: currentLocation.lng,
              addressdetails: 1,
              limit: 50
            },
            timeout: 10000
          }
        );

        if (!fallbackResponse.data?.length) {
          throw new Error(`No hospitals found matching "${searchQuery}"`);
        }

        // Filter and process results
        const hospitals = fallbackResponse.data
          .filter(item => {
            const name = item.display_name.toLowerCase();
            return name.includes('hospital') || 
                   name.includes('medical') || 
                   name.includes('clinic') ||
                   name.includes(searchQuery.toLowerCase());
          })
          .map(hospital => ({
            name: hospital.display_name.split(',')[0] || 'Hospital',
            address: hospital.display_name,
            lat: parseFloat(hospital.lat),
            lng: parseFloat(hospital.lon),
            distance: calculateDistance(
              currentLocation.lat,
              currentLocation.lng,
              hospital.lat,
              hospital.lon
            )
          }))
          .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

        if (hospitals.length === 0) {
          throw new Error(`No hospitals found matching "${searchQuery}"`);
        }

        // Select the nearest hospital
        const nearestHospital = hospitals[0];
        setHospitals(hospitals);
        setSelectedHospital(nearestHospital);
        setError(`Found ${hospitals.length} hospital(s). Showing nearest: ${nearestHospital.name} (${nearestHospital.distance} km away)`);
        return;
      }

      // Process results - calculate distances and sort
      const hospitals = response.data
        .map(hospital => ({
          name: hospital.display_name.split(',')[0] || 'Hospital',
          address: hospital.display_name,
          lat: parseFloat(hospital.lat),
          lng: parseFloat(hospital.lon),
          distance: calculateDistance(
            currentLocation.lat,
            currentLocation.lng,
            hospital.lat,
            hospital.lon
          )
        }))
        .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

      // Select the nearest hospital
      const nearestHospital = hospitals[0];
      setHospitals(hospitals);
      setSelectedHospital(nearestHospital);
      
      // Show success message
      setError(`Found ${hospitals.length} hospital(s). Nearest: ${nearestHospital.name} (${nearestHospital.distance} km away)`);
      
    } catch (error) {
      console.error("Search error:", error);
      const errorMessage = error.message || error.toString() || 'Search failed. Please try again.';
      setError(errorMessage);
      setHospitals([]);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    try {
      setLoading(true);
      setError('');
      await signInWithGoogle();
    } catch (error) {
      setError('Login failed. Please try again.');
      console.error("Authentication Error:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <Container maxWidth="xs" sx={{ 
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)'
      }}>
        <Box sx={{ 
          p: 4,
          bgcolor: 'background.paper',
          borderRadius: 4,
          boxShadow: 3,
          textAlign: 'center'
        }}>
          <MedicalServicesIcon sx={{ fontSize: 60, color: 'primary.main', mb: 2 }} />
          <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold' }}>
            Hospital Locator
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Find nearby medical facilities quickly
          </Typography>
          
          <Button
            variant="contained"
            size="large"
            onClick={handleLogin}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={20} /> : null}
            sx={{
              py: 1.5,
              px: 4,
              borderRadius: 50,
              textTransform: 'none',
              fontSize: 16
            }}
          >
            Continue with Google
          </Button>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth={false} disableGutters sx={{ height: '100vh' }}>
      <Box sx={{ 
        p: 3,
        bgcolor: 'background.paper',
        boxShadow: 1,
        display: 'flex',
        gap: 2,
        alignItems: 'center',
        flexWrap: 'wrap'
      }}>
        <MedicalServicesIcon sx={{ fontSize: 40, color: 'primary.main' }} />
        {user && (
          <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
            Welcome, {user.displayName || user.email}!
          </Typography>
        )}
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Search hospitals or locations..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon color="action" />
              </InputAdornment>
            ),
            endAdornment: (
              <Button 
                variant="contained" 
                color="primary"
                sx={{ borderRadius: 30, px: 3 }}
                onClick={handleManualSearch}
              >
                Search
              </Button>
            ),
            sx: { borderRadius: 30, paddingLeft: 2 }
          }}
        />
        <Button
          variant="outlined"
          color="error"
          onClick={() => signOut(auth)}
          sx={{ minWidth: 120 }}
        >
          Logout
        </Button>
        <Chip
        
        //  icon={<LocationOnIcon />}
          label={location ? "Live Location" : "Manual Location"}
          color={location ? "success" : "warning"}
          sx={{ minWidth: 160 }}
        />
      </Box>

      <Grid container sx={{ height: 'calc(100vh - 100px)' }}>
        <Grid item xs={12} md={4} sx={{ 
          p: 3,
          borderRight: 1,
          borderColor: 'divider',
          overflowY: 'auto'
        }}>
          <Typography variant="h6" sx={{ mb: 2, fontWeight: 'medium' }}>
            Nearby Hospitals {hospitals.length > 0 && `(${hospitals.length})`}
          </Typography>
          
          {error && (
            <Alert 
              severity={error.includes('Found') && error.includes('hospital') ? "success" : "error"}
              sx={{ mb: 2 }}
              action={
                !error.includes('Found') && (
                  <Button 
                    color="inherit" 
                    size="small" 
                    onClick={() => fetchLocationAndHospitals()}
                  >
                    Retry
                  </Button>
                )
              }
            >
              {error}
            </Alert>
          )}
          
          {loading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          )}
          
          {!loading && hospitals.length === 0 && !error && (
            <Alert severity="info" sx={{ mb: 2 }}>
              No hospitals found. Try searching for a different location.
            </Alert>
          )}
          
          {!loading && hospitals.map((hospital, index) => (
            <Card 
              key={index} 
              sx={{ 
                mb: 2,
                transition: '0.3s',
                cursor: 'pointer',
                border: selectedHospital?.name === hospital.name ? '2px solid' : 'none',
                borderColor: 'primary.main',
                '&:hover': { transform: 'translateX(5px)' }
              }}
              onClick={() => setSelectedHospital(hospital)}
            >
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
                      {hospital.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      <LocationOnIcon fontSize="small" /> 
                      {hospital.address.substring(0, 50)}...
                    </Typography>
                    {hospital.distance && (
                      <Typography variant="caption" display="block" sx={{ mt: 1, fontWeight: selectedHospital?.name === hospital.name ? 'bold' : 'normal' }}>
                        📍 {hospital.distance} km away
                      </Typography>
                    )}
                  </Box>
                  {selectedHospital?.name === hospital.name && (
                    <Chip 
                      label="Nearest" 
                      color="primary" 
                      size="small"
                      sx={{ ml: 1 }}
                    />
                  )}
                </Box>
              </CardContent>
            </Card>
          ))}
        </Grid>

        <Grid item xs={12} md={8}>
          {loading && !location ? (
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column',
              height: '100%', 
              alignItems: 'center', 
              justifyContent: 'center',
              gap: 2
            }}>
              <CircularProgress size={60} />
              <Typography variant="body1" color="text.secondary">
                Getting your location...
              </Typography>
            </Box>
          ) : location ? (
            <Map 
              location={location} 
              hospitals={hospitals} 
              searchQuery={searchQuery}
              selectedHospital={selectedHospital}
              onSelectHospital={setSelectedHospital}
            />
          ) : (
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column',
              height: '100%', 
              alignItems: 'center', 
              justifyContent: 'center',
              gap: 2
            }}>
              <LocationOnIcon sx={{ fontSize: 60, color: 'text.secondary' }} />
              <Typography variant="body1" color="text.secondary">
                Location not available
              </Typography>
            </Box>
          )}
        </Grid>
      </Grid>
    </Container>
  );
}

export default App;