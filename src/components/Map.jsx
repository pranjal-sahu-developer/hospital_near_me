import { GoogleMap, LoadScript, Marker, InfoWindow } from '@react-google-maps/api';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Typography, CircularProgress, Box } from '@mui/material';

// Define libraries array as a constant outside component to prevent LoadScript reload
const libraries = ['places', 'marker'];

const MapContainer = ({ location, hospitals, searchQuery = '', selectedHospital: externalSelectedHospital, onSelectHospital }) => {
  const [internalSelectedHospital, setInternalSelectedHospital] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [googleMapsReady, setGoogleMapsReady] = useState(false);
  const [mapInstance, setMapInstance] = useState(null);
  const [markerLibrary, setMarkerLibrary] = useState(null);
  const [useAdvancedMarkers, setUseAdvancedMarkers] = useState(false);
  const [mapError, setMapError] = useState(null);
  
  // Refs to store marker instances
  const userMarkerRef = useRef(null);
  const hospitalMarkersRef = useRef([]);
  const infoWindowRef = useRef(null);
  
  // Use external selectedHospital if provided, otherwise use internal state
  const selectedHospital = externalSelectedHospital !== undefined ? externalSelectedHospital : internalSelectedHospital;
  const setSelectedHospital = onSelectHospital || setInternalSelectedHospital;
  
  const mapStyles = {
    height: "70vh",
    width: "100%"
  };

  // Filter hospitals based on search query
  const filteredHospitals = hospitals.filter(hospital =>
    hospital.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Disable AdvancedMarkerElement for now - use legacy markers only
  // This ensures the map always works regardless of billing/mapId issues
  useEffect(() => {
    setUseAdvancedMarkers(false);
  }, []);

  // Create pin elements for AdvancedMarkerElement
  const createPinElement = useMemo(() => {
    return (color, size = 24) => {
      const pinElement = document.createElement('div');
      pinElement.style.width = `${size}px`;
      pinElement.style.height = `${size}px`;
      pinElement.style.borderRadius = '50%';
      pinElement.style.backgroundColor = color;
      pinElement.style.border = '3px solid white';
      pinElement.style.boxShadow = '0 2px 4px rgba(0,0,0,0.3)';
      return pinElement;
    };
  }, []);

  // Create icon objects for legacy markers
  const userIcon = useMemo(() => {
    if (!googleMapsReady || !window.google?.maps?.SymbolPath) return null;
    return {
      path: window.google.maps.SymbolPath.CIRCLE,
      fillColor: "#4285F4",
      fillOpacity: 1,
      scale: 8,
      strokeColor: "#FFFFFF",
      strokeWeight: 2
    };
  }, [googleMapsReady]);

  const hospitalIcon = useMemo(() => {
    if (!googleMapsReady || !window.google?.maps?.SymbolPath) return null;
    return {
      path: window.google.maps.SymbolPath.CIRCLE,
      fillColor: "#EA4335",
      fillOpacity: 1,
      scale: 6,
      strokeColor: "#FFFFFF",
      strokeWeight: 2
    };
  }, [googleMapsReady]);

  const selectedHospitalIcon = useMemo(() => {
    if (!googleMapsReady || !window.google?.maps?.SymbolPath) return null;
    return {
      path: window.google.maps.SymbolPath.CIRCLE,
      fillColor: "#FFD700",
      fillOpacity: 1,
      scale: 10,
      strokeColor: "#FFFFFF",
      strokeWeight: 3
    };
  }, [googleMapsReady]);

  // Create user location marker (only for AdvancedMarkerElement)
  useEffect(() => {
    if (!useAdvancedMarkers || !mapInstance || !markerLibrary || !location || !googleMapsReady) {
      if (userMarkerRef.current) {
        userMarkerRef.current.map = null;
        userMarkerRef.current = null;
      }
      return;
    }

    try {
      const { AdvancedMarkerElement } = markerLibrary;
      
      if (!userMarkerRef.current) {
        const pinElement = createPinElement('#4285F4', 16);
        userMarkerRef.current = new AdvancedMarkerElement({
          map: mapInstance,
          position: location,
          title: 'Your Current Location',
          content: pinElement,
        });
      } else {
        userMarkerRef.current.position = location;
      }
    } catch (error) {
      console.error('Error creating user marker with AdvancedMarkerElement, falling back to legacy markers:', error);
      setUseAdvancedMarkers(false);
      // Clean up on error
      if (userMarkerRef.current) {
        userMarkerRef.current.map = null;
        userMarkerRef.current = null;
      }
    }

    return () => {
      if (userMarkerRef.current) {
        userMarkerRef.current.map = null;
        userMarkerRef.current = null;
      }
    };
  }, [mapInstance, markerLibrary, location, googleMapsReady, createPinElement, useAdvancedMarkers]);

  // Create hospital markers (only for AdvancedMarkerElement)
  useEffect(() => {
    if (!useAdvancedMarkers || !mapInstance || !markerLibrary || !googleMapsReady) {
      // Clean up all markers
      hospitalMarkersRef.current.forEach(marker => {
        if (marker) marker.map = null;
      });
      hospitalMarkersRef.current = [];
      return;
    }

    try {
      const { AdvancedMarkerElement } = markerLibrary;

      // Clean up old markers
      hospitalMarkersRef.current.forEach(marker => {
        if (marker) marker.map = null;
      });
      hospitalMarkersRef.current = [];

      // Create new markers
      filteredHospitals.forEach((hospital, index) => {
        const isSelected = selectedHospital?.name === hospital.name;
        const color = isSelected ? '#FFD700' : '#EA4335';
        const size = isSelected ? 20 : 12;
        
        const pinElement = createPinElement(color, size);
        const marker = new AdvancedMarkerElement({
          map: mapInstance,
          position: { lat: hospital.lat, lng: hospital.lng },
          title: hospital.name,
          content: pinElement,
        });

        // Add click listener
        marker.addListener('click', () => {
          setSelectedHospital(hospital);
        });

        hospitalMarkersRef.current.push(marker);
      });
    } catch (error) {
      console.error('Error creating hospital markers with AdvancedMarkerElement, falling back to legacy markers:', error);
      setUseAdvancedMarkers(false);
      // Clean up on error
      hospitalMarkersRef.current.forEach(marker => {
        if (marker) marker.map = null;
      });
      hospitalMarkersRef.current = [];
    }

    return () => {
      hospitalMarkersRef.current.forEach(marker => {
        if (marker) {
          marker.map = null;
        }
      });
      hospitalMarkersRef.current = [];
    };
  }, [mapInstance, markerLibrary, filteredHospitals, selectedHospital, googleMapsReady, createPinElement, setSelectedHospital, useAdvancedMarkers]);

  // Handle InfoWindow for selected hospital
  useEffect(() => {
    if (!mapInstance || !googleMapsReady || !selectedHospital) {
      if (infoWindowRef.current) {
        infoWindowRef.current.close();
        infoWindowRef.current = null;
      }
      return;
    }

    if (!infoWindowRef.current) {
      infoWindowRef.current = new window.google.maps.InfoWindow();
    }

    // Find the marker for the selected hospital
    const hospitalIndex = filteredHospitals.findIndex(h => h.name === selectedHospital.name);
    if (hospitalIndex !== -1 && hospitalMarkersRef.current[hospitalIndex]) {
      const marker = hospitalMarkersRef.current[hospitalIndex];
      
      const content = document.createElement('div');
      content.innerHTML = `
        <div style="padding: 8px; min-width: 200px;">
          <div style="font-weight: bold; color: #1976d2; margin-bottom: 8px;">
            🏥 ${selectedHospital.name}
          </div>
          <div style="margin-bottom: 4px;">
            ${selectedHospital.address || 'Address not available'}
          </div>
          ${selectedHospital.distance ? `
            <div style="font-weight: bold; color: #1976d2; margin-top: 8px;">
              📍 ${selectedHospital.distance} km away
            </div>
          ` : ''}
        </div>
      `;

      infoWindowRef.current.setContent(content);
      infoWindowRef.current.open({
        anchor: marker,
        map: mapInstance,
      });

      // Close info window when clicking close button
      infoWindowRef.current.addListener('closeclick', () => {
        setSelectedHospital(null);
      });
    }

    return () => {
      if (infoWindowRef.current) {
        infoWindowRef.current.close();
      }
    };
  }, [mapInstance, selectedHospital, filteredHospitals, googleMapsReady, setSelectedHospital]);

  return (
    <Box position="relative">
      {mapError && (
        <Box
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          display="flex"
          flexDirection="column"
          alignItems="center"
          justifyContent="center"
          bgcolor="rgba(255,255,255,0.95)"
          zIndex={2}
          p={3}
        >
          <Typography variant="h6" color="error" gutterBottom>
            Google Maps Error
          </Typography>
          <Typography variant="body2" color="text.secondary" textAlign="center" mb={2}>
            {mapError}
          </Typography>
          <Typography variant="caption" color="text.secondary" textAlign="center">
            To fix this: Go to Google Cloud Console → APIs & Services → Credentials → 
            Edit your API key → Add "localhost" and your domain to HTTP referrer restrictions
          </Typography>
        </Box>
      )}
      {!mapLoaded && !mapError && (
        <Box
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          display="flex"
          alignItems="center"
          justifyContent="center"
          bgcolor="rgba(255,255,255,0.7)"
          zIndex={1}
        >
          <CircularProgress />
          <Typography variant="body2" ml={2}>
            Loading Map...
          </Typography>
        </Box>
      )}

      <LoadScript
        googleMapsApiKey={process.env.REACT_APP_GOOGLE_MAPS_API_KEY || "AIzaSyDOzBpaWX0qwnqf8vLrhtuZGdtE9Tqpszo"}
        libraries={libraries}
        onLoad={() => {
          setMapLoaded(true);
          // Small delay to ensure window.google is fully available
          setTimeout(() => {
            if (window.google?.maps) {
              setGoogleMapsReady(true);
            }
          }, 100);
        }}
        onError={(error) => {
          console.error("Error loading Google Maps:", error);
          setMapError("Failed to load Google Maps. Please check your API key configuration.");
          setMapLoaded(true); // Still show the map container even if there's an error
        }}
      >
        {location && (
          <GoogleMap
            mapContainerStyle={mapStyles}
            zoom={selectedHospital ? 14 : 13}
            center={selectedHospital ? { lat: selectedHospital.lat, lng: selectedHospital.lng } : location}
            options={{
              // Note: mapId is required for AdvancedMarkerElement
              // If you have a Map ID from Google Cloud Console, add it here: mapId: 'YOUR_MAP_ID'
              // For now, we'll try without it - the map should still render, but AdvancedMarkerElement might not work
              streetViewControl: false,
              mapTypeControlOptions: googleMapsReady && window.google?.maps?.ControlPosition ? {
                position: window.google.maps.ControlPosition.TOP_RIGHT
              } : {}
            }}
            onLoad={(map) => {
              // Store map instance and ensure Google Maps API is ready
              setMapInstance(map);
              if (window.google?.maps) {
                setGoogleMapsReady(true);
              }
            }}
          >
          {/* Use legacy Marker component - always use this for reliability */}
          {location && googleMapsReady && userIcon && (
            <Marker
              position={location}
              icon={userIcon}
              title="Your Current Location"
            />
          )}

          {googleMapsReady && filteredHospitals.length > 0 && filteredHospitals.map((hospital, index) => {
            const isSelected = selectedHospital?.name === hospital.name;
            const icon = isSelected ? selectedHospitalIcon : hospitalIcon;
            
            // Only render if icon is available
            if (!icon) return null;
            
            return (
              <Marker
                key={`hospital-${index}`}
                position={{ lat: hospital.lat, lng: hospital.lng }}
                icon={icon}
                onClick={() => setSelectedHospital(hospital)}
                animation={isSelected && window.google?.maps?.Animation ? window.google.maps.Animation.BOUNCE : null}
              >
                {isSelected && (
                  <InfoWindow
                    onCloseClick={() => setSelectedHospital(null)}
                    position={{ lat: hospital.lat, lng: hospital.lng }}
                  >
                    <Box p={1} minWidth={200}>
                      <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 'bold' }}>
                        🏥 {hospital.name}
                      </Typography>
                      <Typography variant="body2" mt={1}>
                        {hospital.address || 'Address not available'}
                      </Typography>
                      {hospital.distance && (
                        <Typography variant="caption" display="block" mt={1} sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                          📍 {hospital.distance} km away
                        </Typography>
                      )}
                    </Box>
                  </InfoWindow>
                )}
              </Marker>
            );
          })}
          </GoogleMap>
        )}
      </LoadScript>
    </Box>
  );
};

export default MapContainer;
