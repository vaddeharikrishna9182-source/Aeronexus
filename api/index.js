// server/vercelHandler.ts
import dotenv from "dotenv";

// server/app.ts
import express from "express";

// server/routes/api.ts
import { Router } from "express";
import crypto3 from "crypto";
import QRCode from "qrcode";

// server/store.ts
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
var DATA_DIR = process.env.VERCEL ? path.join(os.tmpdir(), "aeronexus_data") : path.resolve(process.cwd(), "data");
var DB_FILE = path.join(DATA_DIR, "aeronexus_db.json");
var persistenceDisabled = false;
var DEFAULT_SETTINGS = {
  delayThresholds: {
    lowMin: 15,
    mediumMin: 30,
    highMin: 60,
    criticalMin: 120
  },
  crewSimulationLimits: {
    maxDutyHours: 12,
    minRestHours: 10
  },
  connectionRiskThresholdMinutes: 45,
  autoRefreshSeconds: 60,
  geminiModelPrimary: "gemini-helium",
  geminiModelSecondary: "gemini-3.5-flash-lite"
};
function isoOffset(minutesFromNow) {
  return new Date(Date.now() + minutesFromNow * 6e4).toISOString();
}
function buildSeedAirports(now) {
  const entries = [
    // Primary operational hubs
    { code: "HYD", icao: "VOHS", name: "Rajiv Gandhi International Airport", city: "Hyderabad", state: "Telangana", country: "India", lat: 17.2403, lng: 78.4294, elev: 2024, tz: "Asia/Kolkata", terminals: ["T1"], runways: 2 },
    { code: "BOM", icao: "VABB", name: "Chhatrapati Shivaji Maharaj International Airport", city: "Mumbai", state: "Maharashtra", country: "India", lat: 19.0896, lng: 72.8656, elev: 37, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 2, status: "CONSTRAINED" },
    { code: "VTZ", icao: "VOVZ", name: "Visakhapatnam International Airport", city: "Visakhapatnam", state: "Andhra Pradesh", country: "India", lat: 17.7212, lng: 83.2245, elev: 15, tz: "Asia/Kolkata", terminals: ["T1"], runways: 2 },
    // Major Indian metros & tier-1 hubs
    { code: "DEL", icao: "VIDP", name: "Indira Gandhi International Airport", city: "New Delhi", state: "Delhi", country: "India", lat: 28.5562, lng: 77.1, elev: 777, tz: "Asia/Kolkata", terminals: ["T1", "T2", "T3"], runways: 4 },
    { code: "BLR", icao: "VOBL", name: "Kempegowda International Airport", city: "Bengaluru", state: "Karnataka", country: "India", lat: 13.1986, lng: 77.7066, elev: 3e3, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 2 },
    { code: "MAA", icao: "VOMM", name: "Chennai International Airport", city: "Chennai", state: "Tamil Nadu", country: "India", lat: 12.9941, lng: 80.1709, elev: 52, tz: "Asia/Kolkata", terminals: ["T1", "T2", "T4"], runways: 2 },
    { code: "CCU", icao: "VECC", name: "Netaji Subhas Chandra Bose International Airport", city: "Kolkata", state: "West Bengal", country: "India", lat: 22.6547, lng: 88.4467, elev: 16, tz: "Asia/Kolkata", terminals: ["T2"], runways: 2 },
    { code: "COK", icao: "VOCI", name: "Cochin International Airport", city: "Kochi", state: "Kerala", country: "India", lat: 10.152, lng: 76.4019, elev: 30, tz: "Asia/Kolkata", terminals: ["T1", "T2", "T3"], runways: 1 },
    { code: "AMD", icao: "VAAH", name: "Sardar Vallabhbhai Patel International Airport", city: "Ahmedabad", state: "Gujarat", country: "India", lat: 23.0772, lng: 72.6347, elev: 189, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    { code: "PNQ", icao: "VAPO", name: "Pune International Airport", city: "Pune", state: "Maharashtra", country: "India", lat: 18.5822, lng: 73.9197, elev: 1942, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    // Major regional & international Indian airports
    { code: "GOI", icao: "VOGO", name: "Dabolim Airport", city: "Vasco da Gama", state: "Goa", country: "India", lat: 15.3808, lng: 73.8314, elev: 150, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "GOX", icao: "VOGA", name: "Manohar International Airport", city: "Mopa", state: "Goa", country: "India", lat: 15.7367, lng: 73.8689, elev: 558, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "JAI", icao: "VIJP", name: "Jaipur International Airport", city: "Jaipur", state: "Rajasthan", country: "India", lat: 26.8242, lng: 75.8122, elev: 1263, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    { code: "LKO", icao: "VILK", name: "Chaudhary Charan Singh International Airport", city: "Lucknow", state: "Uttar Pradesh", country: "India", lat: 26.7606, lng: 80.8893, elev: 410, tz: "Asia/Kolkata", terminals: ["T1", "T2", "T3"], runways: 1 },
    { code: "GAU", icao: "VEGT", name: "Lokpriya Gopinath Bordoloi International Airport", city: "Guwahati", state: "Assam", country: "India", lat: 26.1061, lng: 91.5859, elev: 162, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "TRV", icao: "VOTV", name: "Thiruvananthapuram International Airport", city: "Thiruvananthapuram", state: "Kerala", country: "India", lat: 8.4821, lng: 76.92, elev: 15, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    { code: "IXC", icao: "VICG", name: "Shaheed Bhagat Singh International Airport", city: "Chandigarh", state: "Chandigarh", country: "India", lat: 30.6735, lng: 76.7885, elev: 1012, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "NAG", icao: "VANP", name: "Dr. Babasaheb Ambedkar International Airport", city: "Nagpur", state: "Maharashtra", country: "India", lat: 21.0922, lng: 79.0472, elev: 1033, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IDR", icao: "VAID", name: "Devi Ahilya Bai Holkar Airport", city: "Indore", state: "Madhya Pradesh", country: "India", lat: 22.7218, lng: 75.8011, elev: 1850, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "BBI", icao: "VEBS", name: "Biju Patnaik International Airport", city: "Bhubaneswar", state: "Odisha", country: "India", lat: 20.2444, lng: 85.8178, elev: 138, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    { code: "SXR", icao: "VISR", name: "Sheikh ul-Alam International Airport", city: "Srinagar", state: "Jammu & Kashmir", country: "India", lat: 33.9871, lng: 74.7742, elev: 5429, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "PAT", icao: "VEPT", name: "Jay Prakash Narayan International Airport", city: "Patna", state: "Bihar", country: "India", lat: 25.5913, lng: 85.088, elev: 170, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "VNS", icao: "VEBN", name: "Lal Bahadur Shastri International Airport", city: "Varanasi", state: "Uttar Pradesh", country: "India", lat: 25.4524, lng: 82.8593, elev: 266, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "CJB", icao: "VOCB", name: "Coimbatore International Airport", city: "Coimbatore", state: "Tamil Nadu", country: "India", lat: 11.03, lng: 77.0434, elev: 1324, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IXR", icao: "VERC", name: "Birsa Munda Airport", city: "Ranchi", state: "Jharkhand", country: "India", lat: 23.3143, lng: 85.3217, elev: 2148, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "STV", icao: "VASU", name: "Surat International Airport", city: "Surat", state: "Gujarat", country: "India", lat: 21.1141, lng: 72.7418, elev: 16, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "BDQ", icao: "VABO", name: "Vadodara Airport", city: "Vadodara", state: "Gujarat", country: "India", lat: 22.3362, lng: 73.2263, elev: 129, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "RPR", icao: "VERP", name: "Swami Vivekananda Airport", city: "Raipur", state: "Chhattisgarh", country: "India", lat: 21.1804, lng: 81.7388, elev: 1041, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IXB", icao: "VEBD", name: "Bagdogra International Airport", city: "Siliguri", state: "West Bengal", country: "India", lat: 26.6812, lng: 88.3286, elev: 412, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IMF", icao: "VEIM", name: "Bir Tikendrajit International Airport", city: "Imphal", state: "Manipur", country: "India", lat: 24.76, lng: 93.8967, elev: 2542, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "ATQ", icao: "VIAR", name: "Sri Guru Ram Dass Jee International Airport", city: "Amritsar", state: "Punjab", country: "India", lat: 31.7096, lng: 74.7973, elev: 756, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "CCJ", icao: "VOCL", name: "Calicut International Airport", city: "Kozhikode", state: "Kerala", country: "India", lat: 11.1368, lng: 75.9553, elev: 342, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    { code: "IXE", icao: "VOML", name: "Mangaluru International Airport", city: "Mangaluru", state: "Karnataka", country: "India", lat: 12.9613, lng: 74.8901, elev: 337, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IXM", icao: "VOMD", name: "Madurai Airport", city: "Madurai", state: "Tamil Nadu", country: "India", lat: 9.8345, lng: 78.0934, elev: 459, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "TRZ", icao: "VOTR", name: "Tiruchirappalli International Airport", city: "Tiruchirappalli", state: "Tamil Nadu", country: "India", lat: 10.7654, lng: 78.7097, elev: 288, tz: "Asia/Kolkata", terminals: ["T1", "T2"], runways: 1 },
    { code: "VGA", icao: "VOBZ", name: "Vijayawada International Airport", city: "Vijayawada", state: "Andhra Pradesh", country: "India", lat: 16.5304, lng: 80.7968, elev: 82, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "UDR", icao: "VAUD", name: "Maharana Pratap Airport", city: "Udaipur", state: "Rajasthan", country: "India", lat: 24.6177, lng: 73.8961, elev: 1684, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "BHO", icao: "VABP", name: "Raja Bhoj Airport", city: "Bhopal", state: "Madhya Pradesh", country: "India", lat: 23.2875, lng: 77.3374, elev: 1719, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "DED", icao: "VIDN", name: "Jolly Grant Airport", city: "Dehradun", state: "Uttarakhand", country: "India", lat: 30.1897, lng: 78.1803, elev: 1831, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IXJ", icao: "VIJU", name: "Jammu Airport", city: "Jammu", state: "Jammu & Kashmir", country: "India", lat: 32.6891, lng: 74.8374, elev: 1029, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "IXZ", icao: "VOPB", name: "Veer Savarkar International Airport", city: "Port Blair", state: "Andaman & Nicobar Islands", country: "India", lat: 11.6412, lng: 92.7297, elev: 14, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    { code: "TIR", icao: "VOTP", name: "Tirupati Airport", city: "Tirupati", state: "Andhra Pradesh", country: "India", lat: 13.6325, lng: 79.5433, elev: 350, tz: "Asia/Kolkata", terminals: ["T1"], runways: 1 },
    // Connected international hub corridors
    { code: "DXB", icao: "OMDB", name: "Dubai International Airport", city: "Dubai", state: "Dubai", country: "UAE", lat: 25.2532, lng: 55.3657, elev: 62, tz: "Asia/Dubai", terminals: ["T1", "T2", "T3"], runways: 2 },
    { code: "SIN", icao: "WSSS", name: "Singapore Changi Airport", city: "Singapore", state: "Singapore", country: "Singapore", lat: 1.3644, lng: 103.9915, elev: 22, tz: "Asia/Singapore", terminals: ["T1", "T2", "T3", "T4"], runways: 3 },
    { code: "DOH", icao: "OTHH", name: "Hamad International Airport", city: "Doha", state: "Doha", country: "Qatar", lat: 25.2731, lng: 51.6081, elev: 13, tz: "Asia/Qatar", terminals: ["T1"], runways: 2 },
    { code: "LHR", icao: "EGLL", name: "London Heathrow Airport", city: "London", state: "Greater London", country: "United Kingdom", lat: 51.47, lng: -0.4543, elev: 83, tz: "Europe/London", terminals: ["T2", "T3", "T4", "T5"], runways: 2 }
  ];
  return entries.map((e) => ({
    id: `APT-${e.code}`,
    code: e.code,
    icao: e.icao,
    name: e.name,
    city: e.city,
    state: e.state,
    country: e.country,
    latitude: e.lat,
    longitude: e.lng,
    elevationFt: e.elev,
    timezone: e.tz,
    terminals: e.terminals,
    runwayCount: e.runways,
    operationalStatus: e.status ?? "OPERATIONAL",
    dataSource: "REAL",
    createdAt: now,
    updatedAt: now
  }));
}
function buildSeedData() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const airports = buildSeedAirports(now);
  const gates = [
    // HYD
    { id: "G-HYD-01", airportId: "APT-HYD", gateNumber: "G01", terminal: "T1", aircraftCompatibility: ["A320", "A321", "B737"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-HYD-101", scheduledStart: isoOffset(-30), scheduledEnd: isoOffset(45), estimatedReleaseTime: isoOffset(45), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-HYD-02", airportId: "APT-HYD", gateNumber: "G02", terminal: "T1", aircraftCompatibility: ["A320", "A321", "B737", "B787"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-HYD-102", scheduledStart: isoOffset(-10), scheduledEnd: isoOffset(85), estimatedReleaseTime: isoOffset(85), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-HYD-03", airportId: "APT-HYD", gateNumber: "G03", terminal: "T1", aircraftCompatibility: ["A320", "B737", "ATR72"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-HYD-04", airportId: "APT-HYD", gateNumber: "G04", terminal: "T1", aircraftCompatibility: ["A320", "A321", "B737", "B787"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-HYD-05", airportId: "APT-HYD", gateNumber: "G05", terminal: "T1", aircraftCompatibility: ["A320", "A321"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-HYD-103", scheduledStart: isoOffset(10), scheduledEnd: isoOffset(110), estimatedReleaseTime: isoOffset(110), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-HYD-06", airportId: "APT-HYD", gateNumber: "G06", terminal: "T1", aircraftCompatibility: ["A320", "B737"], availabilityStatus: "MAINTENANCE", currentFlightId: null, scheduledStart: isoOffset(-60), scheduledEnd: isoOffset(180), estimatedReleaseTime: isoOffset(180), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    // BOM
    { id: "G-BOM-01", airportId: "APT-BOM", gateNumber: "42", terminal: "T2", aircraftCompatibility: ["A320", "A321", "B737", "B787"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-BOM-201", scheduledStart: isoOffset(-20), scheduledEnd: isoOffset(120), estimatedReleaseTime: isoOffset(120), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-BOM-02", airportId: "APT-BOM", gateNumber: "43", terminal: "T2", aircraftCompatibility: ["A320", "A321", "B737", "B787"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-BOM-202", scheduledStart: isoOffset(-15), scheduledEnd: isoOffset(75), estimatedReleaseTime: isoOffset(75), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-BOM-03", airportId: "APT-BOM", gateNumber: "44", terminal: "T2", aircraftCompatibility: ["A320", "A321", "B737"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-BOM-04", airportId: "APT-BOM", gateNumber: "12", terminal: "T1", aircraftCompatibility: ["A320", "B737"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-BOM-203", scheduledStart: isoOffset(0), scheduledEnd: isoOffset(90), estimatedReleaseTime: isoOffset(90), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-BOM-05", airportId: "APT-BOM", gateNumber: "14", terminal: "T1", aircraftCompatibility: ["A320", "A321", "B737"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    // VTZ
    { id: "G-VTZ-01", airportId: "APT-VTZ", gateNumber: "A1", terminal: "T1", aircraftCompatibility: ["A320", "A321", "B737", "ATR72"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-VTZ-301", scheduledStart: isoOffset(-15), scheduledEnd: isoOffset(60), estimatedReleaseTime: isoOffset(60), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-VTZ-02", airportId: "APT-VTZ", gateNumber: "A2", terminal: "T1", aircraftCompatibility: ["A320", "B737"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-VTZ-302", scheduledStart: isoOffset(20), scheduledEnd: isoOffset(95), estimatedReleaseTime: isoOffset(95), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-VTZ-03", airportId: "APT-VTZ", gateNumber: "A3", terminal: "T1", aircraftCompatibility: ["A320", "B737", "ATR72"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-VTZ-04", airportId: "APT-VTZ", gateNumber: "A4", terminal: "T1", aircraftCompatibility: ["A320", "A321"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    // Additional major metro hubs (DEL, BLR, MAA, CCU, COK)
    { id: "G-DEL-01", airportId: "APT-DEL", gateNumber: "D12", terminal: "T3", aircraftCompatibility: ["A320", "A321", "B737", "B787"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-DEL-401", scheduledStart: isoOffset(-20), scheduledEnd: isoOffset(90), estimatedReleaseTime: isoOffset(90), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-DEL-02", airportId: "APT-DEL", gateNumber: "D14", terminal: "T3", aircraftCompatibility: ["A320", "A321", "B787"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-BLR-01", airportId: "APT-BLR", gateNumber: "B08", terminal: "T2", aircraftCompatibility: ["A320", "A321", "B737"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-BLR-501", scheduledStart: isoOffset(-10), scheduledEnd: isoOffset(70), estimatedReleaseTime: isoOffset(70), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-BLR-02", airportId: "APT-BLR", gateNumber: "B10", terminal: "T1", aircraftCompatibility: ["A320", "B737", "ATR72"], availabilityStatus: "AVAILABLE", currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-MAA-01", airportId: "APT-MAA", gateNumber: "M04", terminal: "T2", aircraftCompatibility: ["A320", "A321", "B737"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-MAA-601", scheduledStart: isoOffset(-15), scheduledEnd: isoOffset(60), estimatedReleaseTime: isoOffset(60), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-CCU-01", airportId: "APT-CCU", gateNumber: "C18", terminal: "T2", aircraftCompatibility: ["A320", "A321", "B737"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-CCU-701", scheduledStart: isoOffset(-5), scheduledEnd: isoOffset(80), estimatedReleaseTime: isoOffset(80), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "G-COK-01", airportId: "APT-COK", gateNumber: "K06", terminal: "T3", aircraftCompatibility: ["A320", "B737", "B787"], availabilityStatus: "OCCUPIED", currentFlightId: "FLT-COK-801", scheduledStart: isoOffset(0), scheduledEnd: isoOffset(100), estimatedReleaseTime: isoOffset(100), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now }
  ];
  const flights = [
    // HYD
    {
      id: "FLT-HYD-101",
      flightNumber: "6E 504",
      airline: "IndiGo",
      aircraftType: "A320",
      aircraftRegistration: "VT-IVH",
      airportId: "APT-HYD",
      direction: "DEPARTURE",
      originCode: "HYD",
      destinationCode: "DEL",
      scheduledDeparture: isoOffset(25),
      estimatedDeparture: isoOffset(25),
      actualDeparture: null,
      scheduledArrival: isoOffset(155),
      estimatedArrival: isoOffset(155),
      actualArrival: null,
      status: "BOARDING",
      delayMinutes: 0,
      gateId: "G-HYD-01",
      gateNumber: "G01",
      terminal: "T1",
      downstreamFlightId: "FLT-HYD-105",
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-HYD-102",
      flightNumber: "AI 542",
      airline: "Air India",
      aircraftType: "B787",
      aircraftRegistration: "VT-ANK",
      airportId: "APT-HYD",
      direction: "DEPARTURE",
      originCode: "HYD",
      destinationCode: "BOM",
      scheduledDeparture: isoOffset(40),
      estimatedDeparture: isoOffset(108),
      actualDeparture: null,
      scheduledArrival: isoOffset(125),
      estimatedArrival: isoOffset(193),
      actualArrival: null,
      status: "DELAYED",
      delayMinutes: 68,
      gateId: "G-HYD-02",
      gateNumber: "G02",
      terminal: "T1",
      downstreamFlightId: "FLT-BOM-205",
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-HYD-103",
      flightNumber: "UK 872",
      airline: "Vistara",
      aircraftType: "A321",
      aircraftRegistration: "VT-TVB",
      airportId: "APT-HYD",
      direction: "ARRIVAL",
      originCode: "BLR",
      destinationCode: "HYD",
      scheduledDeparture: isoOffset(-35),
      estimatedDeparture: isoOffset(-35),
      actualDeparture: isoOffset(-32),
      scheduledArrival: isoOffset(45),
      estimatedArrival: isoOffset(45),
      actualArrival: null,
      status: "IN_FLIGHT",
      delayMinutes: 0,
      gateId: "G-HYD-05",
      gateNumber: "G05",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-HYD-104",
      flightNumber: "QP 1124",
      airline: "Akasa Air",
      aircraftType: "B737",
      aircraftRegistration: "VT-YAA",
      airportId: "APT-HYD",
      direction: "DEPARTURE",
      originCode: "HYD",
      destinationCode: "VTZ",
      scheduledDeparture: isoOffset(135),
      estimatedDeparture: isoOffset(135),
      actualDeparture: null,
      scheduledArrival: isoOffset(205),
      estimatedArrival: isoOffset(205),
      actualArrival: null,
      status: "SCHEDULED",
      delayMinutes: 0,
      gateId: "G-HYD-03",
      gateNumber: "G03",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-HYD-105",
      flightNumber: "6E 619",
      airline: "IndiGo",
      aircraftType: "A320",
      aircraftRegistration: "VT-IVH",
      airportId: "APT-HYD",
      direction: "ARRIVAL",
      originCode: "DEL",
      destinationCode: "HYD",
      scheduledDeparture: isoOffset(195),
      estimatedDeparture: isoOffset(195),
      actualDeparture: null,
      scheduledArrival: isoOffset(325),
      estimatedArrival: isoOffset(325),
      actualArrival: null,
      status: "SCHEDULED",
      delayMinutes: 0,
      gateId: "G-HYD-04",
      gateNumber: "G04",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-HYD-106",
      flightNumber: "SG 418",
      airline: "SpiceJet",
      aircraftType: "B737",
      aircraftRegistration: "VT-SZK",
      airportId: "APT-HYD",
      direction: "ARRIVAL",
      originCode: "MAA",
      destinationCode: "HYD",
      scheduledDeparture: isoOffset(-110),
      estimatedDeparture: isoOffset(-110),
      actualDeparture: isoOffset(-108),
      scheduledArrival: isoOffset(-25),
      estimatedArrival: isoOffset(-25),
      actualArrival: isoOffset(-22),
      status: "LANDED",
      delayMinutes: 0,
      gateId: null,
      gateNumber: null,
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    // BOM
    {
      id: "FLT-BOM-201",
      flightNumber: "AI 102",
      airline: "Air India",
      aircraftType: "B787",
      aircraftRegistration: "VT-ANL",
      airportId: "APT-BOM",
      direction: "DEPARTURE",
      originCode: "BOM",
      destinationCode: "LHR",
      scheduledDeparture: isoOffset(55),
      estimatedDeparture: isoOffset(102),
      actualDeparture: null,
      scheduledArrival: isoOffset(590),
      estimatedArrival: isoOffset(637),
      actualArrival: null,
      status: "DELAYED",
      delayMinutes: 47,
      gateId: "G-BOM-01",
      gateNumber: "42",
      terminal: "T2",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-BOM-202",
      flightNumber: "6E 171",
      airline: "IndiGo",
      aircraftType: "A321",
      aircraftRegistration: "VT-IUQ",
      airportId: "APT-BOM",
      direction: "DEPARTURE",
      originCode: "BOM",
      destinationCode: "HYD",
      scheduledDeparture: isoOffset(35),
      estimatedDeparture: isoOffset(35),
      actualDeparture: null,
      scheduledArrival: isoOffset(115),
      estimatedArrival: isoOffset(115),
      actualArrival: null,
      status: "BOARDING",
      delayMinutes: 0,
      gateId: "G-BOM-02",
      gateNumber: "43",
      terminal: "T2",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-BOM-203",
      flightNumber: "QP 1301",
      airline: "Akasa Air",
      aircraftType: "B737",
      aircraftRegistration: "VT-YAC",
      airportId: "APT-BOM",
      direction: "DEPARTURE",
      originCode: "BOM",
      destinationCode: "VTZ",
      scheduledDeparture: isoOffset(65),
      estimatedDeparture: isoOffset(65),
      actualDeparture: null,
      scheduledArrival: isoOffset(180),
      estimatedArrival: isoOffset(180),
      actualArrival: null,
      status: "SCHEDULED",
      delayMinutes: 0,
      gateId: "G-BOM-04",
      gateNumber: "12",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-BOM-204",
      flightNumber: "UK 996",
      airline: "Vistara",
      aircraftType: "A320",
      aircraftRegistration: "VT-TNW",
      airportId: "APT-BOM",
      direction: "ARRIVAL",
      originCode: "DEL",
      destinationCode: "BOM",
      scheduledDeparture: isoOffset(-60),
      estimatedDeparture: isoOffset(-42),
      actualDeparture: isoOffset(-40),
      scheduledArrival: isoOffset(65),
      estimatedArrival: isoOffset(85),
      actualArrival: null,
      status: "DELAYED",
      delayMinutes: 20,
      gateId: "G-BOM-03",
      gateNumber: "44",
      terminal: "T2",
      downstreamFlightId: "FLT-BOM-205",
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-BOM-205",
      flightNumber: "AI 645",
      airline: "Air India",
      aircraftType: "A320",
      aircraftRegistration: "VT-EXM",
      airportId: "APT-BOM",
      direction: "DEPARTURE",
      originCode: "BOM",
      destinationCode: "DXB",
      scheduledDeparture: isoOffset(165),
      estimatedDeparture: isoOffset(165),
      actualDeparture: null,
      scheduledArrival: isoOffset(345),
      estimatedArrival: isoOffset(345),
      actualArrival: null,
      status: "SCHEDULED",
      delayMinutes: 0,
      gateId: "G-BOM-05",
      gateNumber: "14",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    // VTZ
    {
      id: "FLT-VTZ-301",
      flightNumber: "6E 742",
      airline: "IndiGo",
      aircraftType: "A320",
      aircraftRegistration: "VT-ITR",
      airportId: "APT-VTZ",
      direction: "DEPARTURE",
      originCode: "VTZ",
      destinationCode: "HYD",
      scheduledDeparture: isoOffset(30),
      estimatedDeparture: isoOffset(66),
      actualDeparture: null,
      scheduledArrival: isoOffset(105),
      estimatedArrival: isoOffset(141),
      actualArrival: null,
      status: "DELAYED",
      delayMinutes: 36,
      gateId: "G-VTZ-01",
      gateNumber: "A1",
      terminal: "T1",
      downstreamFlightId: "FLT-HYD-104",
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-VTZ-302",
      flightNumber: "AI 452",
      airline: "Air India",
      aircraftType: "A321",
      aircraftRegistration: "VT-PPL",
      airportId: "APT-VTZ",
      direction: "ARRIVAL",
      originCode: "DEL",
      destinationCode: "VTZ",
      scheduledDeparture: isoOffset(-45),
      estimatedDeparture: isoOffset(-45),
      actualDeparture: isoOffset(-43),
      scheduledArrival: isoOffset(80),
      estimatedArrival: isoOffset(80),
      actualArrival: null,
      status: "IN_FLIGHT",
      delayMinutes: 0,
      gateId: "G-VTZ-02",
      gateNumber: "A2",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-VTZ-303",
      flightNumber: "6E 409",
      airline: "IndiGo",
      aircraftType: "ATR72",
      aircraftRegistration: "VT-IYG",
      airportId: "APT-VTZ",
      direction: "DEPARTURE",
      originCode: "VTZ",
      destinationCode: "MAA",
      scheduledDeparture: isoOffset(120),
      estimatedDeparture: isoOffset(120),
      actualDeparture: null,
      scheduledArrival: isoOffset(210),
      estimatedArrival: isoOffset(210),
      actualArrival: null,
      status: "SCHEDULED",
      delayMinutes: 0,
      gateId: "G-VTZ-03",
      gateNumber: "A3",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-VTZ-304",
      flightNumber: "IX 2741",
      airline: "Air India Express",
      aircraftType: "B737",
      aircraftRegistration: "VT-BXJ",
      airportId: "APT-VTZ",
      direction: "DEPARTURE",
      originCode: "VTZ",
      destinationCode: "BLR",
      scheduledDeparture: isoOffset(160),
      estimatedDeparture: isoOffset(160),
      actualDeparture: null,
      scheduledArrival: isoOffset(250),
      estimatedArrival: isoOffset(250),
      actualArrival: null,
      status: "SCHEDULED",
      delayMinutes: 0,
      gateId: "G-VTZ-04",
      gateNumber: "A4",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    // Expanded national & international trunk corridors (synthetic demonstration flights)
    {
      id: "FLT-DEL-401",
      flightNumber: "AI 401",
      airline: "Air India",
      aircraftType: "A321",
      aircraftRegistration: "VT-PPA",
      airportId: "APT-DEL",
      direction: "DEPARTURE",
      originCode: "DEL",
      destinationCode: "CCU",
      scheduledDeparture: isoOffset(-15),
      estimatedDeparture: isoOffset(-15),
      actualDeparture: isoOffset(-12),
      scheduledArrival: isoOffset(115),
      estimatedArrival: isoOffset(115),
      actualArrival: null,
      status: "IN_FLIGHT",
      delayMinutes: 0,
      gateId: "G-DEL-01",
      gateNumber: "D12",
      terminal: "T3",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-DEL-402",
      flightNumber: "6E 2134",
      airline: "IndiGo",
      aircraftType: "A320",
      aircraftRegistration: "VT-IVM",
      airportId: "APT-DEL",
      direction: "DEPARTURE",
      originCode: "DEL",
      destinationCode: "SXR",
      scheduledDeparture: isoOffset(30),
      estimatedDeparture: isoOffset(52),
      actualDeparture: null,
      scheduledArrival: isoOffset(115),
      estimatedArrival: isoOffset(137),
      actualArrival: null,
      status: "DELAYED",
      delayMinutes: 22,
      gateId: "G-DEL-02",
      gateNumber: "D14",
      terminal: "T3",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-BLR-501",
      flightNumber: "QP 1352",
      airline: "Akasa Air",
      aircraftType: "B737",
      aircraftRegistration: "VT-YAF",
      airportId: "APT-BLR",
      direction: "DEPARTURE",
      originCode: "BLR",
      destinationCode: "COK",
      scheduledDeparture: isoOffset(-20),
      estimatedDeparture: isoOffset(-20),
      actualDeparture: isoOffset(-18),
      scheduledArrival: isoOffset(50),
      estimatedArrival: isoOffset(50),
      actualArrival: null,
      status: "IN_FLIGHT",
      delayMinutes: 0,
      gateId: "G-BLR-01",
      gateNumber: "B08",
      terminal: "T2",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-BLR-502",
      flightNumber: "6E 6012",
      airline: "IndiGo",
      aircraftType: "A320",
      aircraftRegistration: "VT-ITN",
      airportId: "APT-BLR",
      direction: "DEPARTURE",
      originCode: "BLR",
      destinationCode: "AMD",
      scheduledDeparture: isoOffset(45),
      estimatedDeparture: isoOffset(45),
      actualDeparture: null,
      scheduledArrival: isoOffset(180),
      estimatedArrival: isoOffset(180),
      actualArrival: null,
      status: "BOARDING",
      delayMinutes: 0,
      gateId: "G-BLR-02",
      gateNumber: "B10",
      terminal: "T1",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-MAA-601",
      flightNumber: "6E 231",
      airline: "IndiGo",
      aircraftType: "A321",
      aircraftRegistration: "VT-IUR",
      airportId: "APT-MAA",
      direction: "DEPARTURE",
      originCode: "MAA",
      destinationCode: "SIN",
      scheduledDeparture: isoOffset(-30),
      estimatedDeparture: isoOffset(-30),
      actualDeparture: isoOffset(-26),
      scheduledArrival: isoOffset(210),
      estimatedArrival: isoOffset(210),
      actualArrival: null,
      status: "IN_FLIGHT",
      delayMinutes: 0,
      gateId: "G-MAA-01",
      gateNumber: "M04",
      terminal: "T2",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-CCU-701",
      flightNumber: "AI 729",
      airline: "Air India",
      aircraftType: "A320",
      aircraftRegistration: "VT-EXR",
      airportId: "APT-CCU",
      direction: "DEPARTURE",
      originCode: "CCU",
      destinationCode: "GAU",
      scheduledDeparture: isoOffset(-10),
      estimatedDeparture: isoOffset(-10),
      actualDeparture: isoOffset(-8),
      scheduledArrival: isoOffset(65),
      estimatedArrival: isoOffset(65),
      actualArrival: null,
      status: "IN_FLIGHT",
      delayMinutes: 0,
      gateId: "G-CCU-01",
      gateNumber: "C18",
      terminal: "T2",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "FLT-COK-801",
      flightNumber: "IX 419",
      airline: "Air India Express",
      aircraftType: "B737",
      aircraftRegistration: "VT-BXC",
      airportId: "APT-COK",
      direction: "DEPARTURE",
      originCode: "COK",
      destinationCode: "DOH",
      scheduledDeparture: isoOffset(20),
      estimatedDeparture: isoOffset(20),
      actualDeparture: null,
      scheduledArrival: isoOffset(275),
      estimatedArrival: isoOffset(275),
      actualArrival: null,
      status: "BOARDING",
      delayMinutes: 0,
      gateId: "G-COK-01",
      gateNumber: "K06",
      terminal: "T3",
      downstreamFlightId: null,
      isSimulated: true,
      dataSource: "SIMULATED",
      lastUpdated: now,
      createdAt: now,
      updatedAt: now
    }
  ];
  const passengers = [
    { id: "PAX-001", bookingReference: "ANX-H101", flightId: "FLT-HYD-102", name: "Ananya Rao", seatNumber: "12A", contactPhone: "+919848001001", contactEmail: "ananya.rao@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: "FLT-BOM-205", connectionFlightNumber: "AI 645", connectionTimeMinutes: 35, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-50), checkInToken: "CHK-ANX-H101", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-002", bookingReference: "ANX-H102", flightId: "FLT-HYD-102", name: "Vikram Reddy", seatNumber: "14C", contactPhone: "+919848001002", contactEmail: "vikram.reddy@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: "FLT-BOM-201", connectionFlightNumber: "AI 102", connectionTimeMinutes: 22, specialAssistance: "Wheelchair (WCHR)", rebookingEligible: true, checkedInAt: isoOffset(-45), checkInToken: "CHK-ANX-H102", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-003", bookingReference: "ANX-H103", flightId: "FLT-HYD-102", name: "Meera Nair", seatNumber: "04F", contactPhone: "+919848001003", contactEmail: "meera.nair@example.test", boardingStatus: "BOOKED", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: null, checkInToken: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-004", bookingReference: "ANX-H104", flightId: "FLT-HYD-102", name: "Karthik Sharma", seatNumber: "18B", contactPhone: "+919848001004", contactEmail: "karthik.sharma@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: "FLT-BOM-205", connectionFlightNumber: "AI 645", connectionTimeMinutes: 40, specialAssistance: "Unaccompanied Minor", rebookingEligible: true, checkedInAt: isoOffset(-38), checkInToken: "CHK-ANX-H104", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-005", bookingReference: "ANX-H105", flightId: "FLT-HYD-101", name: "Priya Menon", seatNumber: "09D", contactPhone: "+919848001005", contactEmail: "priya.menon@example.test", boardingStatus: "BOARDED", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: false, checkedInAt: isoOffset(-75), checkInToken: "CHK-ANX-H105", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-006", bookingReference: "ANX-H106", flightId: "FLT-HYD-101", name: "Rohan Kulkarni", seatNumber: "22E", contactPhone: "+919848001006", contactEmail: "rohan.k@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-60), checkInToken: "CHK-ANX-H106", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-007", bookingReference: "ANX-B201", flightId: "FLT-BOM-201", name: "Siddharth Joshi", seatNumber: "02A", contactPhone: "+919820002001", contactEmail: "siddharth.j@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: "Senior Priority", rebookingEligible: true, checkedInAt: isoOffset(-55), checkInToken: "CHK-ANX-B201", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-008", bookingReference: "ANX-B202", flightId: "FLT-BOM-201", name: "Neha Deshmukh", seatNumber: "16C", contactPhone: "+919820002002", contactEmail: "neha.d@example.test", boardingStatus: "BOOKED", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: null, checkInToken: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-009", bookingReference: "ANX-B203", flightId: "FLT-BOM-204", name: "Arjun Malhotra", seatNumber: "11F", contactPhone: "+919820002003", contactEmail: "arjun.m@example.test", boardingStatus: "BOARDED", connectionFlightId: "FLT-BOM-205", connectionFlightNumber: "AI 645", connectionTimeMinutes: 38, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-95), checkInToken: "CHK-ANX-B203", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-010", bookingReference: "ANX-B204", flightId: "FLT-BOM-202", name: "Divya Iyer", seatNumber: "07B", contactPhone: "+919820002004", contactEmail: "divya.iyer@example.test", boardingStatus: "BOARDED", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: false, checkedInAt: isoOffset(-80), checkInToken: "CHK-ANX-B204", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-011", bookingReference: "ANX-V301", flightId: "FLT-VTZ-301", name: "Sravani Devi", seatNumber: "05A", contactPhone: "+919440003001", contactEmail: "sravani.d@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: "FLT-HYD-104", connectionFlightNumber: "QP 1124", connectionTimeMinutes: 30, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-42), checkInToken: "CHK-ANX-V301", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-012", bookingReference: "ANX-V302", flightId: "FLT-VTZ-301", name: "Praveen Kumar", seatNumber: "19C", contactPhone: "+919440003002", contactEmail: "praveen.k@example.test", boardingStatus: "CHECKED_IN", connectionFlightId: "FLT-HYD-102", connectionFlightNumber: "AI 542", connectionTimeMinutes: 25, specialAssistance: "Medical Oxygen Notice", rebookingEligible: true, checkedInAt: isoOffset(-35), checkInToken: "CHK-ANX-V302", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-013", bookingReference: "ANX-V303", flightId: "FLT-VTZ-302", name: "Lakshmi Prasad", seatNumber: "08E", contactPhone: "+919440003003", contactEmail: "lakshmi.p@example.test", boardingStatus: "BOARDED", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: false, checkedInAt: isoOffset(-100), checkInToken: "CHK-ANX-V303", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "PAX-014", bookingReference: "ANX-H107", flightId: "FLT-HYD-104", name: "Farhan Siddiqui", seatNumber: "15A", contactPhone: "+919848001007", contactEmail: "farhan.s@example.test", boardingStatus: "BOOKED", connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: null, checkInToken: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now }
  ];
  const baggage = [
    {
      id: "BAG-001",
      baggageTag: "AI-780412",
      passengerId: "PAX-001",
      bookingReference: "ANX-H101",
      flightId: "FLT-HYD-102",
      currentStatus: "Delayed",
      handlingLocation: "HYD T1 Make-Up Carousel 3",
      connectionFlightId: "FLT-BOM-205",
      transferRequired: true,
      atRisk: true,
      riskReason: "Outbound flight delayed 68 min; tight transfer to AI 645 at BOM",
      weightKg: 21.4,
      history: [
        { status: "Checked In", location: "HYD T1 Counter 14", timestamp: isoOffset(-55), note: "Tag printed (Synthetic demo record)" },
        { status: "Screened", location: "HYD BHS Security Belt 2", timestamp: isoOffset(-48), note: "Cleared X-ray inspection" },
        { status: "Delayed", location: "HYD T1 Make-Up Carousel 3", timestamp: isoOffset(-12), note: "Held due to departure delay on AI 542" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-002",
      baggageTag: "AI-780419",
      passengerId: "PAX-002",
      bookingReference: "ANX-H102",
      flightId: "FLT-HYD-102",
      currentStatus: "Delayed",
      handlingLocation: "HYD T1 Priority Bay A",
      connectionFlightId: "FLT-BOM-201",
      transferRequired: true,
      atRisk: true,
      riskReason: "Connection window to AI 102 reduced below 45 min threshold",
      weightKg: 18,
      history: [
        { status: "Checked In", location: "HYD T1 Assistance Desk", timestamp: isoOffset(-50), note: "Priority transfer tag attached" },
        { status: "Screened", location: "HYD BHS Security Belt 1", timestamp: isoOffset(-43), note: "Cleared screening" },
        { status: "Delayed", location: "HYD T1 Priority Bay A", timestamp: isoOffset(-10), note: "Awaiting transfer sequencing" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-003",
      baggageTag: "AI-780431",
      passengerId: "PAX-004",
      bookingReference: "ANX-H104",
      flightId: "FLT-HYD-102",
      currentStatus: "Screened",
      handlingLocation: "HYD T1 Sortation Loop B",
      connectionFlightId: "FLT-BOM-205",
      transferRequired: true,
      atRisk: true,
      riskReason: "Connection flight transfer requires manual ramp escort",
      weightKg: 14.5,
      history: [
        { status: "Checked In", location: "HYD T1 Counter 16", timestamp: isoOffset(-40), note: "Unaccompanied minor baggage flag" },
        { status: "Screened", location: "HYD T1 Sortation Loop B", timestamp: isoOffset(-32), note: "Cleared screening" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-004",
      baggageTag: "6E-504118",
      passengerId: "PAX-005",
      bookingReference: "ANX-H105",
      flightId: "FLT-HYD-101",
      currentStatus: "Loaded",
      handlingLocation: "Aircraft VT-IVH Hold 1",
      connectionFlightId: null,
      transferRequired: false,
      atRisk: false,
      riskReason: null,
      weightKg: 15.2,
      history: [
        { status: "Checked In", location: "HYD T1 Counter 4", timestamp: isoOffset(-78), note: "Accepted" },
        { status: "Screened", location: "HYD BHS Line 3", timestamp: isoOffset(-65), note: "Cleared" },
        { status: "Loaded", location: "Aircraft VT-IVH Hold 1", timestamp: isoOffset(-20), note: "Manifest confirmed" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-005",
      baggageTag: "AI-102881",
      passengerId: "PAX-007",
      bookingReference: "ANX-B201",
      flightId: "FLT-BOM-201",
      currentStatus: "Screened",
      handlingLocation: "BOM T2 Level 3 Sortation",
      connectionFlightId: null,
      transferRequired: false,
      atRisk: false,
      riskReason: null,
      weightKg: 27.6,
      history: [
        { status: "Checked In", location: "BOM T2 Zone D", timestamp: isoOffset(-58), note: "International baggage tag issued" },
        { status: "Screened", location: "BOM T2 Level 3 Sortation", timestamp: isoOffset(-45), note: "Cleared customs & security scan" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-006",
      baggageTag: "UK-996312",
      passengerId: "PAX-009",
      bookingReference: "ANX-B203",
      flightId: "FLT-BOM-204",
      currentStatus: "In Transit",
      handlingLocation: "Inbound Aircraft VT-TNW",
      connectionFlightId: "FLT-BOM-205",
      transferRequired: true,
      atRisk: true,
      riskReason: "Inbound delay reduces BOM transfer margin",
      weightKg: 19.8,
      history: [
        { status: "Checked In", location: "DEL T3 Counter 22", timestamp: isoOffset(-95), note: "Through-checked to DXB" },
        { status: "Loaded", location: "Aircraft VT-TNW Aft Hold", timestamp: isoOffset(-65), note: "Loaded" },
        { status: "In Transit", location: "Inbound Aircraft VT-TNW", timestamp: isoOffset(-40), note: "En route to BOM" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-007",
      baggageTag: "6E-742904",
      passengerId: "PAX-011",
      bookingReference: "ANX-V301",
      flightId: "FLT-VTZ-301",
      currentStatus: "Delayed",
      handlingLocation: "VTZ T1 Apron Cart 2",
      connectionFlightId: "FLT-HYD-104",
      transferRequired: true,
      atRisk: true,
      riskReason: "Flight 6E 742 delayed 36 min; connecting bag flagged at HYD",
      weightKg: 16.3,
      history: [
        { status: "Checked In", location: "VTZ T1 Counter 3", timestamp: isoOffset(-45), note: "Accepted" },
        { status: "Screened", location: "VTZ Security Belt 1", timestamp: isoOffset(-37), note: "Cleared" },
        { status: "Delayed", location: "VTZ T1 Apron Cart 2", timestamp: isoOffset(-15), note: "Awaiting revised departure slot" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "BAG-008",
      baggageTag: "6E-742911",
      passengerId: "PAX-012",
      bookingReference: "ANX-V302",
      flightId: "FLT-VTZ-301",
      currentStatus: "Exception",
      handlingLocation: "VTZ T1 Manual Inspection Bay",
      connectionFlightId: "FLT-HYD-102",
      transferRequired: true,
      atRisk: true,
      riskReason: "Special handling medical bag requires transfer verification",
      weightKg: 12.1,
      history: [
        { status: "Checked In", location: "VTZ T1 Special Desk", timestamp: isoOffset(-38), note: "Medical notice attached" },
        { status: "Exception", location: "VTZ T1 Manual Inspection Bay", timestamp: isoOffset(-20), note: "Pending transfer clearance" }
      ],
      isSimulated: true,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    }
  ];
  const crew = [
    { id: "CRW-001", identifier: "EMP-HYD-101", name: "Capt. Rajesh Varma", role: "CAPTAIN", baseAirportId: "APT-HYD", assignedFlightId: "FLT-HYD-102", availability: "ASSIGNED", dutyStartTime: isoOffset(-480), dutyEndTime: isoOffset(210), dutyHoursElapsed: 8, maxDutyHoursLimit: 12, restPeriodHours: 11.5, minRestHoursRequired: 10, qualifications: ["B787", "A320"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-002", identifier: "EMP-HYD-102", name: "FO Aditi Kulkarni", role: "FIRST_OFFICER", baseAirportId: "APT-HYD", assignedFlightId: "FLT-HYD-102", availability: "ASSIGNED", dutyStartTime: isoOffset(-600), dutyEndTime: isoOffset(150), dutyHoursElapsed: 10, maxDutyHoursLimit: 12, restPeriodHours: 10.2, minRestHoursRequired: 10, qualifications: ["B787"], hasDutyWarning: true, warningReason: "Approaching simulated 12h duty limit after 68m delay", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-003", identifier: "EMP-HYD-103", name: "Capt. Suresh Babu", role: "CAPTAIN", baseAirportId: "APT-HYD", assignedFlightId: null, availability: "AVAILABLE", dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 14, minRestHoursRequired: 10, qualifications: ["B787", "A320", "A321"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-004", identifier: "EMP-HYD-104", name: "FO Kavya Rao", role: "FIRST_OFFICER", baseAirportId: "APT-HYD", assignedFlightId: null, availability: "AVAILABLE", dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 12.8, minRestHoursRequired: 10, qualifications: ["B787", "B737"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-005", identifier: "EMP-HYD-105", name: "Purser Sneha Pillai", role: "PURSER", baseAirportId: "APT-HYD", assignedFlightId: "FLT-HYD-101", availability: "ASSIGNED", dutyStartTime: isoOffset(-180), dutyEndTime: isoOffset(300), dutyHoursElapsed: 3, maxDutyHoursLimit: 12, restPeriodHours: 13, minRestHoursRequired: 10, qualifications: ["A320", "A321"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-006", identifier: "EMP-BOM-201", name: "Capt. Sameer Gokhale", role: "CAPTAIN", baseAirportId: "APT-BOM", assignedFlightId: "FLT-BOM-201", availability: "ASSIGNED", dutyStartTime: isoOffset(-240), dutyEndTime: isoOffset(360), dutyHoursElapsed: 4, maxDutyHoursLimit: 12, restPeriodHours: 16, minRestHoursRequired: 10, qualifications: ["B787"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-007", identifier: "EMP-BOM-202", name: "FO Tanvi Patil", role: "FIRST_OFFICER", baseAirportId: "APT-BOM", assignedFlightId: null, availability: "AVAILABLE", dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 15, minRestHoursRequired: 10, qualifications: ["A320", "B737", "B787"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-008", identifier: "EMP-BOM-203", name: "CC Rohit Sawant", role: "CABIN_CREW", baseAirportId: "APT-BOM", assignedFlightId: null, availability: "REST", dutyStartTime: isoOffset(-900), dutyEndTime: isoOffset(-180), dutyHoursElapsed: 12, maxDutyHoursLimit: 12, restPeriodHours: 3, minRestHoursRequired: 10, qualifications: ["A320", "B787"], hasDutyWarning: true, warningReason: "Mandatory simulated rest period not completed (3.0h / 10h)", isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-009", identifier: "EMP-VTZ-301", name: "Capt. Naveen Chandra", role: "CAPTAIN", baseAirportId: "APT-VTZ", assignedFlightId: "FLT-VTZ-301", availability: "ASSIGNED", dutyStartTime: isoOffset(-300), dutyEndTime: isoOffset(240), dutyHoursElapsed: 5, maxDutyHoursLimit: 12, restPeriodHours: 11, minRestHoursRequired: 10, qualifications: ["A320", "ATR72"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-010", identifier: "EMP-VTZ-302", name: "FO Harika Naidu", role: "FIRST_OFFICER", baseAirportId: "APT-VTZ", assignedFlightId: null, availability: "AVAILABLE", dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 13.5, minRestHoursRequired: 10, qualifications: ["A320", "B737"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now },
    { id: "CRW-011", identifier: "EMP-VTZ-303", name: "Purser Deepak Rao", role: "PURSER", baseAirportId: "APT-VTZ", assignedFlightId: "FLT-VTZ-301", availability: "ASSIGNED", dutyStartTime: isoOffset(-150), dutyEndTime: isoOffset(270), dutyHoursElapsed: 2.5, maxDutyHoursLimit: 12, restPeriodHours: 12, minRestHoursRequired: 10, qualifications: ["A320", "A321"], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: "SIMULATED", createdAt: now, updatedAt: now }
  ];
  const disruptions = [
    {
      id: "DIS-HYD-001",
      flightId: "FLT-HYD-102",
      flightNumber: "AI 542",
      airportId: "APT-HYD",
      airportCode: "HYD",
      disruptionType: "FLIGHT_DELAY",
      severity: "HIGH",
      description: "Flight AI 542 (HYD \u2192 BOM) delayed 68 minutes. High connection impact and crew duty margin warning detected.",
      detectionTimestamp: now,
      evidenceSource: "Deterministic Delay Engine (Threshold: 60\u2013119 min = HIGH)",
      status: "ACTIVE",
      operationalImpact: "4 passengers impacted (3 connecting), 3 baggage records at risk, FO approaching 12h simulated duty limit.",
      isSimulated: true,
      simulationScenario: null,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "DIS-BOM-001",
      flightId: "FLT-BOM-201",
      flightNumber: "AI 102",
      airportId: "APT-BOM",
      airportCode: "BOM",
      disruptionType: "FLIGHT_DELAY",
      severity: "MEDIUM",
      description: "Flight AI 102 (BOM \u2192 LHR) delayed 47 minutes. International wide-body stand occupancy extended.",
      detectionTimestamp: now,
      evidenceSource: "Deterministic Delay Engine (Threshold: 30\u201359 min = MEDIUM)",
      status: "ACTIVE",
      operationalImpact: "2 passengers impacted (1 senior priority), Gate 42 occupancy extended.",
      isSimulated: true,
      simulationScenario: null,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "DIS-VTZ-001",
      flightId: "FLT-VTZ-301",
      flightNumber: "6E 742",
      airportId: "APT-VTZ",
      airportCode: "VTZ",
      disruptionType: "FLIGHT_DELAY",
      severity: "MEDIUM",
      description: "Flight 6E 742 (VTZ \u2192 HYD) delayed 36 minutes. Transfer baggage exception flagged at VTZ.",
      detectionTimestamp: now,
      evidenceSource: "Deterministic Delay Engine (Threshold: 30\u201359 min = MEDIUM)",
      status: "ACTIVE",
      operationalImpact: "2 connecting passengers impacted, 1 medical baggage record in manual inspection.",
      isSimulated: true,
      simulationScenario: null,
      dataSource: "SIMULATED",
      createdAt: now,
      updatedAt: now
    }
  ];
  const auditLogs = [
    {
      id: `AUD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      timestamp: now,
      actorId: null,
      actorEmail: "system@aeronexus.local",
      actorRole: "SYSTEM",
      action: "INITIALIZE_DIGITAL_TWIN",
      category: "DATA_SYNC",
      resourceType: "SYSTEM",
      resourceId: "INDIA-HUB-NETWORK",
      details: `Seeded ${airports.length} aeronautical airport references (42 Indian airports + 4 international hubs) and clearly labeled synthetic operational records.`,
      outcome: "SUCCESS"
    }
  ];
  return {
    users: [],
    airports,
    gates,
    flights,
    passengers,
    baggage,
    crew,
    disruptions,
    agentRuns: [],
    recoveryPlans: [],
    notifications: [],
    auditLogs,
    settings: DEFAULT_SETTINGS,
    baselineSnapshot: {
      flights: structuredClone(flights),
      gates: structuredClone(gates),
      crew: structuredClone(crew),
      passengers: structuredClone(passengers),
      baggage: structuredClone(baggage),
      disruptions: structuredClone(disruptions)
    }
  };
}
var dbCache = null;
function ensureDataDir() {
  if (persistenceDisabled) return false;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    return true;
  } catch {
    persistenceDisabled = true;
    return false;
  }
}
function ensureSeededAirports(db) {
  const existingCodes = new Set(db.airports.map((a) => a.code));
  const seedAirports = buildSeedAirports((/* @__PURE__ */ new Date()).toISOString());
  let changed = false;
  for (const apt of seedAirports) {
    if (!existingCodes.has(apt.code)) {
      db.airports.push(apt);
      changed = true;
    }
  }
  return changed;
}
function getDb() {
  if (dbCache) return dbCache;
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      dbCache = JSON.parse(raw);
      if (!dbCache.settings) dbCache.settings = DEFAULT_SETTINGS;
      if (!dbCache.baselineSnapshot) {
        dbCache.baselineSnapshot = {
          flights: structuredClone(dbCache.flights),
          gates: structuredClone(dbCache.gates),
          crew: structuredClone(dbCache.crew),
          passengers: structuredClone(dbCache.passengers),
          baggage: structuredClone(dbCache.baggage),
          disruptions: structuredClone(dbCache.disruptions)
        };
      }
      if (ensureSeededAirports(dbCache)) {
        saveDb();
      }
      return dbCache;
    } catch {
    }
  }
  dbCache = buildSeedData();
  saveDb();
  return dbCache;
}
function saveDb() {
  if (!dbCache || !ensureDataDir()) return;
  try {
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(dbCache, null, 2), "utf-8");
    fs.renameSync(tmpFile, DB_FILE);
  } catch {
    persistenceDisabled = true;
  }
}
function generateId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}
function addAuditLog(entry) {
  const db = getDb();
  const record = {
    ...entry,
    id: generateId("AUD"),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.auditLogs.unshift(record);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  saveDb();
  return record;
}
function resetSimulationsToBaseline() {
  const db = getDb();
  const clearedSimulations = db.disruptions.filter((d) => d.simulationScenario !== null).length;
  if (db.baselineSnapshot) {
    db.flights = structuredClone(db.baselineSnapshot.flights);
    db.gates = structuredClone(db.baselineSnapshot.gates);
    db.crew = structuredClone(db.baselineSnapshot.crew);
    db.passengers = structuredClone(db.baselineSnapshot.passengers);
    db.baggage = structuredClone(db.baselineSnapshot.baggage);
    db.disruptions = structuredClone(db.baselineSnapshot.disruptions);
  }
  saveDb();
  return { restoredFlights: db.flights.length, clearedSimulations };
}

// server/auth.ts
import crypto2 from "crypto";
var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
var revokedTokens = /* @__PURE__ */ new Set();
var EPHEMERAL_SECRET = crypto2.randomBytes(32).toString("hex");
function getSessionSecret() {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}
function signPayload(encodedPayload) {
  return crypto2.createHmac("sha256", getSessionSecret()).update(encodedPayload).digest("base64url");
}
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const hash = crypto2.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}
function verifyPassword(password, salt, storedHash) {
  try {
    const derived = crypto2.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHash, "hex");
    if (derived.length !== stored.length) return false;
    return crypto2.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}
function toSafeUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  };
}
function createSession(user) {
  const now = Date.now();
  const payload = {
    jti: crypto2.randomBytes(12).toString("hex"),
    userId: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = signPayload(encodedPayload);
  return `${encodedPayload}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;
  const expectedSig = signPayload(encodedPayload);
  try {
    const a = Buffer.from(providedSig, "utf-8");
    const b = Buffer.from(expectedSig, "utf-8");
    if (a.length !== b.length || !crypto2.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf-8"));
    if (!parsed.userId || !parsed.role || !parsed.expiresAt || parsed.expiresAt < Date.now()) {
      return null;
    }
    return {
      token,
      userId: parsed.userId,
      role: parsed.role,
      email: parsed.email,
      name: parsed.name,
      createdAt: parsed.createdAt,
      expiresAt: parsed.expiresAt
    };
  } catch {
    return null;
  }
}
function deleteSession(token) {
  if (!token) return;
  revokedTokens.add(token);
  if (revokedTokens.size > 5e3) {
    const oldest = revokedTokens.values().next().value;
    if (oldest) revokedTokens.delete(oldest);
  }
}
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }
  req.authUser = session;
  next();
}
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.authUser) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      addAuditLog({
        actorId: req.authUser.userId,
        actorEmail: req.authUser.email,
        actorRole: req.authUser.role,
        action: "UNAUTHORIZED_ACCESS_ATTEMPT",
        category: "AUTH",
        resourceType: "ENDPOINT",
        resourceId: req.originalUrl,
        details: `Role ${req.authUser.role} attempted action requiring ${allowedRoles.join(", ")}`,
        outcome: "FAILURE"
      });
      res.status(403).json({
        error: `Insufficient permissions. Requires role: ${allowedRoles.join(" or ")}.`
      });
      return;
    }
    next();
  };
}
function maskEmail(email) {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}
function maskPhone(phone) {
  if (phone.length <= 4) return "****";
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimit(maxRequests, windowMs) {
  return (req, res, next) => {
    const key = `${req.ip || "unknown"}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const current = rateBuckets.get(key);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxRequests) {
      res.status(429).json({
        error: "Too many requests. Please slow down and try again shortly."
      });
      return;
    }
    current.count += 1;
    next();
  };
}

// server/schemas.ts
import { z } from "zod";
var LoginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(200)
});
var RegisterSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200)
});
var AdminBootstrapSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200)
});
var CreateUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200),
  role: z.enum(["ADMIN", "OPERATOR", "VIEWER"])
});
var CreateAirportSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(4),
  icao: z.string().trim().toUpperCase().min(4).max(4),
  name: z.string().trim().min(3).max(160),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80).default("India"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevationFt: z.number().min(-200).max(18e3).default(100),
  timezone: z.string().trim().min(3).max(60).default("Asia/Kolkata"),
  terminals: z.array(z.string().trim().min(1).max(20)).min(1),
  runwayCount: z.number().int().min(1).max(8).default(2)
});
var SimulateDisruptionSchema = z.object({
  flightId: z.string().trim().min(1).max(80),
  scenario: z.enum([
    "DELAY_30",
    "DELAY_60",
    "DELAY_90",
    "CANCELLATION",
    "DIVERSION",
    "SEVERE_WEATHER",
    "GATE_UNAVAILABLE",
    "CREW_UNAVAILABLE"
  ]),
  notes: z.string().trim().max(400).optional()
});
var RecoveryDecisionSchema = z.object({
  notes: z.string().trim().max(500).optional()
});
var NotificationSendSchema = z.object({
  passengerId: z.string().trim().optional(),
  flightId: z.string().trim().optional(),
  templateName: z.enum([
    "FLIGHT_DELAY_ALERT",
    "FLIGHT_CANCELLATION_ALERT",
    "GATE_CHANGE_ALERT",
    "REBOOKING_ADVISORY",
    "CHECKIN_LINK"
  ]),
  messageBody: z.string().trim().min(5).max(1e3),
  includeCheckInLink: z.boolean().optional()
});
var UpdateSettingsSchema = z.object({
  delayThresholds: z.object({
    lowMin: z.number().int().min(5).max(60),
    mediumMin: z.number().int().min(15).max(120),
    highMin: z.number().int().min(30).max(240),
    criticalMin: z.number().int().min(60).max(480)
  }).optional(),
  crewSimulationLimits: z.object({
    maxDutyHours: z.number().min(4).max(20),
    minRestHours: z.number().min(4).max(24)
  }).optional(),
  connectionRiskThresholdMinutes: z.number().int().min(15).max(180).optional(),
  autoRefreshSeconds: z.number().int().min(15).max(300).optional(),
  geminiModelPrimary: z.string().trim().min(3).max(80).optional(),
  geminiModelSecondary: z.string().trim().min(3).max(80).optional()
});
var RecommendedActionZodSchema = z.object({
  action_id: z.string().min(1),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  department: z.enum(["FLIGHT_OPS", "PASSENGER", "GATE", "BAGGAGE", "CREW", "SECURITY"]),
  action: z.string().min(3),
  reason: z.string().min(3),
  requires_human_approval: z.boolean(),
  status: z.enum(["PENDING_APPROVAL", "APPROVED", "REJECTED"]).default("PENDING_APPROVAL")
});
var RecoveryPlanOutputZodSchema = z.object({
  summary: z.string().min(5),
  impact_analysis: z.object({
    flight_impact: z.array(z.string()),
    passenger_impact: z.array(z.string()),
    gate_impact: z.array(z.string()),
    baggage_impact: z.array(z.string()),
    crew_impact: z.array(z.string())
  }),
  recommended_actions: z.array(RecommendedActionZodSchema).min(1),
  operational_risks: z.array(z.string()),
  assumptions: z.array(z.string()),
  missing_information: z.array(z.string()),
  human_approval_required: z.boolean()
});
var AgentNarrativeOutputZodSchema = z.object({
  executive_summary: z.string().min(5),
  key_findings: z.array(z.string()).min(1),
  recommendations: z.array(z.string()).min(1),
  risk_notes: z.array(z.string())
});

// server/engines/operationalEngines.ts
function classifyDelaySeverity(delayMinutes, thresholds) {
  if (delayMinutes >= thresholds.criticalMin) return "CRITICAL";
  if (delayMinutes >= thresholds.highMin) return "HIGH";
  if (delayMinutes >= thresholds.mediumMin) return "MEDIUM";
  if (delayMinutes >= thresholds.lowMin) return "LOW";
  return null;
}
function detectGateConflicts(flights, gates) {
  const conflicts = [];
  for (const gate of gates) {
    const assigned = flights.filter(
      (f) => f.gateId === gate.id && f.status !== "CANCELLED" && f.status !== "LANDED"
    );
    if ((gate.availabilityStatus === "MAINTENANCE" || gate.availabilityStatus === "UNAVAILABLE") && assigned.length > 0) {
      conflicts.push({
        gateId: gate.id,
        gateNumber: gate.gateNumber,
        terminal: gate.terminal,
        conflictingFlightIds: assigned.map((f) => f.id),
        reason: `Gate ${gate.gateNumber} is marked ${gate.availabilityStatus} while assigned to ${assigned.map((f) => f.flightNumber).join(", ")}`
      });
    }
    for (const flight of assigned) {
      if (gate.aircraftCompatibility.length > 0 && !gate.aircraftCompatibility.includes(flight.aircraftType)) {
        conflicts.push({
          gateId: gate.id,
          gateNumber: gate.gateNumber,
          terminal: gate.terminal,
          conflictingFlightIds: [flight.id],
          reason: `Aircraft type ${flight.aircraftType} (${flight.flightNumber}) incompatible with Gate ${gate.gateNumber} (${gate.aircraftCompatibility.join("/")})`
        });
      }
    }
    for (let i = 0; i < assigned.length; i += 1) {
      for (let j = i + 1; j < assigned.length; j += 1) {
        const a = assigned[i];
        const b = assigned[j];
        const aAnchor = new Date(
          a.direction === "DEPARTURE" ? a.estimatedDeparture : a.estimatedArrival
        ).getTime();
        const bAnchor = new Date(
          b.direction === "DEPARTURE" ? b.estimatedDeparture : b.estimatedArrival
        ).getTime();
        const aStart = aAnchor - 45 * 6e4;
        const aEnd = aAnchor + 20 * 6e4;
        const bStart = bAnchor - 45 * 6e4;
        const bEnd = bAnchor + 20 * 6e4;
        if (aStart < bEnd && bStart < aEnd) {
          conflicts.push({
            gateId: gate.id,
            gateNumber: gate.gateNumber,
            terminal: gate.terminal,
            conflictingFlightIds: [a.id, b.id],
            reason: `Overlapping occupancy between ${a.flightNumber} and ${b.flightNumber} at Gate ${gate.gateNumber}`
          });
        }
      }
    }
  }
  return conflicts;
}
function findAlternativeGates(flight, gates, flights) {
  const fAnchor = new Date(
    flight.direction === "DEPARTURE" ? flight.estimatedDeparture : flight.estimatedArrival
  ).getTime();
  const fStart = fAnchor - 45 * 6e4;
  const fEnd = fAnchor + 20 * 6e4;
  return gates.filter((g) => {
    if (g.airportId !== flight.airportId) return false;
    if (g.id === flight.gateId) return false;
    if (g.availabilityStatus === "MAINTENANCE" || g.availabilityStatus === "UNAVAILABLE") {
      return false;
    }
    if (g.aircraftCompatibility.length > 0 && !g.aircraftCompatibility.includes(flight.aircraftType)) {
      return false;
    }
    const overlap = flights.some((other) => {
      if (other.id === flight.id || other.gateId !== g.id) return false;
      if (other.status === "CANCELLED" || other.status === "LANDED") return false;
      const oAnchor = new Date(
        other.direction === "DEPARTURE" ? other.estimatedDeparture : other.estimatedArrival
      ).getTime();
      return fStart < oAnchor + 20 * 6e4 && oAnchor - 45 * 6e4 < fEnd;
    });
    return !overlap;
  });
}
function evaluateCrewConstraints(crewList, flights, limits) {
  const warnings = [];
  for (const member of crewList) {
    const flight = member.assignedFlightId ? flights.find((f) => f.id === member.assignedFlightId) : void 0;
    if (member.availability === "UNAVAILABLE" && flight && flight.status !== "CANCELLED") {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Assigned crew member is marked UNAVAILABLE for ${flight.flightNumber}`,
        severity: "CRITICAL"
      });
    }
    const projectedDuty = member.dutyHoursElapsed + (flight ? flight.delayMinutes / 60 : 0);
    if (projectedDuty >= limits.maxDutyHours) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight?.id ?? null,
        reason: `Projected duty ${projectedDuty.toFixed(1)}h exceeds simulated limit of ${limits.maxDutyHours}h`,
        severity: "CRITICAL"
      });
    } else if (projectedDuty >= limits.maxDutyHours - 1.5 && flight) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Projected duty ${projectedDuty.toFixed(1)}h approaching simulated ${limits.maxDutyHours}h cap`,
        severity: "WARNING"
      });
    }
    if (member.restPeriodHours < limits.minRestHours && flight) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Rest period ${member.restPeriodHours.toFixed(1)}h below simulated ${limits.minRestHours}h requirement`,
        severity: "CRITICAL"
      });
    }
    if (flight && !member.qualifications.includes(flight.aircraftType)) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Crew qualification (${member.qualifications.join(", ")}) does not cover ${flight.aircraftType}`,
        severity: "CRITICAL"
      });
    }
  }
  return warnings;
}
function evaluatePassengerImpact(flight, passengers, connectionThresholdMin) {
  const affected = passengers.filter((p) => p.flightId === flight.id);
  const connecting = affected.filter((p) => p.connectionFlightId !== null);
  const missedConnectionRisks = connecting.filter((p) => {
    const baseWindow = p.connectionTimeMinutes ?? 60;
    const adjusted = baseWindow - flight.delayMinutes;
    return flight.status === "CANCELLED" || flight.status === "DIVERTED" || adjusted < connectionThresholdMin;
  });
  const specialAssistance = affected.filter((p) => p.specialAssistance !== null);
  const rebookingEligible = affected.filter((p) => p.rebookingEligible);
  return {
    totalAffected: affected.length,
    connectingCount: connecting.length,
    missedConnectionRiskCount: missedConnectionRisks.length,
    specialAssistanceCount: specialAssistance.length,
    rebookingEligibleCount: rebookingEligible.length,
    affectedPassengers: affected,
    missedConnectionPassengers: missedConnectionRisks,
    specialAssistancePassengers: specialAssistance
  };
}
function evaluateBaggageImpact(flight, baggageList) {
  const affected = baggageList.filter((b) => b.flightId === flight.id);
  const transferBags = affected.filter((b) => b.transferRequired);
  const delayedOrException = affected.filter(
    (b) => b.currentStatus === "Delayed" || b.currentStatus === "Exception"
  );
  const atRisk = affected.filter(
    (b) => b.atRisk || flight.status === "CANCELLED" || flight.status === "DIVERTED" || b.transferRequired && flight.delayMinutes >= 30
  );
  return {
    totalAffected: affected.length,
    transferCount: transferBags.length,
    delayedOrExceptionCount: delayedOrException.length,
    atRiskCount: atRisk.length,
    bags: affected
  };
}
function syncFlightAndResourceRiskFlags(flights, gates, crew, baggage, settings) {
  const gateConflicts = detectGateConflicts(flights, gates);
  for (const g of gates) {
    const related = gateConflicts.filter((c) => c.gateId === g.id);
    g.hasConflict = related.length > 0;
    g.conflictReason = related.length > 0 ? related[0].reason : null;
  }
  const crewWarnings = evaluateCrewConstraints(crew, flights, settings.crewSimulationLimits);
  for (const c of crew) {
    const related = crewWarnings.filter((w) => w.crewId === c.id);
    c.hasDutyWarning = related.length > 0;
    c.warningReason = related.length > 0 ? related[0].reason : null;
  }
  for (const b of baggage) {
    const flt = flights.find((f) => f.id === b.flightId);
    if (!flt) continue;
    if (flt.status === "CANCELLED") {
      b.atRisk = true;
      b.riskReason = `Associated flight ${flt.flightNumber} is cancelled; requires baggage pull or reroute`;
    } else if (flt.status === "DIVERTED") {
      b.atRisk = true;
      b.riskReason = `Associated flight ${flt.flightNumber} is diverted; arrival reclaim reconciliation needed`;
    } else if (b.transferRequired && flt.delayMinutes >= 30) {
      b.atRisk = true;
      b.riskReason = `Transfer bag on ${flt.flightNumber} delayed ${flt.delayMinutes} min`;
    } else if (b.currentStatus === "Exception" || b.currentStatus === "Delayed") {
      b.atRisk = true;
    } else {
      b.atRisk = false;
      b.riskReason = null;
    }
  }
  return { gateConflicts, crewWarnings };
}
function applyWhatIfSimulation(params) {
  const { flight, scenario, airportCode, gates, crew, passengers, baggage, settings, notes } = params;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const shiftTime = (iso, mins) => new Date(new Date(iso).getTime() + mins * 6e4).toISOString();
  let disruptionType = "FLIGHT_DELAY";
  let severity = "MEDIUM";
  let description = "";
  let operationalImpact = "";
  switch (scenario) {
    case "DELAY_30":
    case "DELAY_60":
    case "DELAY_90": {
      const added = scenario === "DELAY_30" ? 30 : scenario === "DELAY_60" ? 60 : 90;
      flight.delayMinutes += added;
      flight.estimatedDeparture = shiftTime(flight.estimatedDeparture, added);
      flight.estimatedArrival = shiftTime(flight.estimatedArrival, added);
      flight.status = "DELAYED";
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = "FLIGHT_DELAY";
      severity = classifyDelaySeverity(flight.delayMinutes, settings.delayThresholds) ?? "LOW";
      description = `Simulated +${added} min delay on ${flight.flightNumber} (total delay ${flight.delayMinutes} min).`;
      break;
    }
    case "CANCELLATION": {
      flight.status = "CANCELLED";
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = "FLIGHT_CANCELLATION";
      severity = "CRITICAL";
      description = `Simulated flight cancellation for ${flight.flightNumber} (${flight.originCode} \u2192 ${flight.destinationCode}).`;
      break;
    }
    case "DIVERSION": {
      flight.status = "DIVERTED";
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = "FLIGHT_DIVERSION";
      severity = "CRITICAL";
      description = `Simulated diversion for ${flight.flightNumber} away from scheduled destination ${flight.destinationCode}.`;
      break;
    }
    case "SEVERE_WEATHER": {
      flight.delayMinutes += 75;
      flight.estimatedDeparture = shiftTime(flight.estimatedDeparture, 75);
      flight.estimatedArrival = shiftTime(flight.estimatedArrival, 75);
      flight.status = "DELAYED";
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = "WEATHER_RISK";
      severity = "HIGH";
      description = `Simulated severe weather operational watch affecting ${flight.flightNumber} (+75 min buffer applied).`;
      break;
    }
    case "GATE_UNAVAILABLE": {
      const gate = gates.find((g) => g.id === flight.gateId);
      if (gate) {
        gate.availabilityStatus = "UNAVAILABLE";
        gate.hasConflict = true;
        gate.conflictReason = `Simulated unavailability on Gate ${gate.gateNumber} while assigned to ${flight.flightNumber}`;
        gate.updatedAt = now;
      }
      disruptionType = "GATE_CONFLICT";
      severity = "HIGH";
      description = `Simulated gate unavailability for ${flight.flightNumber} (Gate ${flight.gateNumber ?? "Unassigned"}).`;
      break;
    }
    case "CREW_UNAVAILABLE": {
      const assignedCrew = crew.filter((c) => c.assignedFlightId === flight.id);
      if (assignedCrew.length > 0) {
        assignedCrew[0].availability = "UNAVAILABLE";
        assignedCrew[0].hasDutyWarning = true;
        assignedCrew[0].warningReason = `Simulated unavailability reported for ${assignedCrew[0].name}`;
        assignedCrew[0].updatedAt = now;
      }
      disruptionType = "CREW_UNAVAILABILITY";
      severity = "HIGH";
      description = `Simulated crew unavailability affecting ${flight.flightNumber}.`;
      break;
    }
  }
  const paxImpact = evaluatePassengerImpact(
    flight,
    passengers,
    settings.connectionRiskThresholdMinutes
  );
  const bagImpact = evaluateBaggageImpact(flight, baggage);
  operationalImpact = `${paxImpact.totalAffected} passengers affected (${paxImpact.missedConnectionRiskCount} connection risks), ${bagImpact.atRiskCount} baggage items flagged.${notes ? ` Operator note: ${notes}` : ""}`;
  return {
    id: generateId("SIM"),
    flightId: flight.id,
    flightNumber: flight.flightNumber,
    airportId: flight.airportId,
    airportCode,
    disruptionType,
    severity,
    description,
    detectionTimestamp: now,
    evidenceSource: `Manual What-If Simulation (${scenario})`,
    status: "ACTIVE",
    operationalImpact,
    isSimulated: true,
    simulationScenario: scenario,
    dataSource: "SIMULATED",
    createdAt: now,
    updatedAt: now
  };
}

// server/services/externalApis.ts
var weatherCache = /* @__PURE__ */ new Map();
var telemetryCache = /* @__PURE__ */ new Map();
var lastTelemetrySync = /* @__PURE__ */ new Map();
var WEATHER_TTL_MS = 5 * 60 * 1e3;
var TELEMETRY_TTL_MS = 45 * 1e3;
var WMO_LABELS = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Slight snow",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Heavy thunderstorm with hail"
};
function labelFromWmo(code) {
  if (code === null || code === void 0) return "Unknown";
  return WMO_LABELS[code] ?? `Weather code ${code}`;
}
async function fetchWithTimeout(url, options = {}, timeoutMs = 7e3) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
async function getAirportWeather(airport) {
  const cached = weatherCache.get(airport.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${airport.latitude}&longitude=${airport.longitude}&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,visibility&hourly=temperature_2m,precipitation,weather_code,wind_speed_10m&forecast_days=1&timezone=auto`;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 7e3);
    if (!resp.ok) {
      throw new Error(`Open-Meteo HTTP ${resp.status}`);
    }
    const json = await resp.json();
    const cur = json.current ?? {};
    const windSpeed = typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : null;
    const precip = typeof cur.precipitation === "number" ? cur.precipitation : null;
    const visibility = typeof cur.visibility === "number" ? cur.visibility : null;
    const code = typeof cur.weather_code === "number" ? cur.weather_code : null;
    const riskNotes = [];
    let risk = "LOW";
    if (code !== null && code >= 95) {
      risk = "HIGH";
      riskNotes.push("Thunderstorm activity reported; potential ramp pause and approach delays.");
    }
    if (precip !== null && precip >= 5) {
      risk = "HIGH";
      riskNotes.push(`Heavy precipitation (${precip.toFixed(1)} mm) may reduce runway braking efficiency.`);
    } else if (precip !== null && precip > 0.5) {
      if (risk === "LOW") risk = "MODERATE";
      riskNotes.push(`Active precipitation (${precip.toFixed(1)} mm) reported.`);
    }
    if (windSpeed !== null && windSpeed >= 40) {
      risk = "HIGH";
      riskNotes.push(`Strong winds (${windSpeed.toFixed(0)} km/h) may require crosswind checks.`);
    } else if (windSpeed !== null && windSpeed >= 25) {
      if (risk === "LOW") risk = "MODERATE";
      riskNotes.push(`Elevated surface winds (${windSpeed.toFixed(0)} km/h).`);
    }
    if (visibility !== null && visibility < 1500) {
      risk = "HIGH";
      riskNotes.push(`Low visibility (${Math.round(visibility)} m); low-visibility procedures may apply.`);
    } else if (visibility !== null && visibility < 4e3) {
      if (risk === "LOW") risk = "MODERATE";
      riskNotes.push(`Reduced visibility (${Math.round(visibility)} m).`);
    }
    if (riskNotes.length === 0) {
      riskNotes.push("Current Open-Meteo metrics show nominal operational conditions.");
    }
    const times = json.hourly?.time ?? [];
    const currentIdx = Math.max(
      0,
      times.findIndex((t) => new Date(t).getTime() >= Date.now() - 30 * 6e4)
    );
    const forecastNext6Hours = times.slice(currentIdx, currentIdx + 6).map((t, offset) => {
      const idx = currentIdx + offset;
      return {
        time: t,
        temperatureC: json.hourly?.temperature_2m?.[idx] ?? null,
        windSpeedKmh: json.hourly?.wind_speed_10m?.[idx] ?? null,
        precipitationMm: json.hourly?.precipitation?.[idx] ?? null,
        conditionLabel: labelFromWmo(json.hourly?.weather_code?.[idx] ?? null)
      };
    });
    const data = {
      airportId: airport.id,
      airportCode: airport.code,
      status: "AVAILABLE",
      source: "Open-Meteo API",
      fetchedAt: now,
      isStale: false,
      temperatureC: typeof cur.temperature_2m === "number" ? cur.temperature_2m : null,
      windSpeedKmh: windSpeed,
      windDirectionDeg: typeof cur.wind_direction_10m === "number" ? cur.wind_direction_10m : null,
      precipitationMm: precip,
      visibilityMeters: visibility,
      weatherCode: code,
      conditionLabel: labelFromWmo(code),
      operationalRisk: risk,
      riskNotes,
      forecastNext6Hours,
      errorMessage: null
    };
    weatherCache.set(airport.id, { data, expiresAt: Date.now() + WEATHER_TTL_MS });
    return data;
  } catch (err) {
    const stale = cached?.data;
    if (stale) {
      return {
        ...stale,
        isStale: true,
        errorMessage: `Refresh failed (${err instanceof Error ? err.message : "network error"}); showing cached snapshot.`
      };
    }
    return {
      airportId: airport.id,
      airportCode: airport.code,
      status: "UNAVAILABLE",
      source: "Open-Meteo API",
      fetchedAt: now,
      isStale: false,
      temperatureC: null,
      windSpeedKmh: null,
      windDirectionDeg: null,
      precipitationMm: null,
      visibilityMeters: null,
      weatherCode: null,
      conditionLabel: "Unavailable",
      operationalRisk: "LOW",
      riskNotes: [
        "Live weather could not be retrieved. Weather is never fabricated or assumed as a delay cause."
      ],
      forecastNext6Hours: [],
      errorMessage: err instanceof Error ? err.message : "Open-Meteo request failed"
    };
  }
}
async function getAirportTelemetry(airport) {
  const cached = telemetryCache.get(airport.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const delta = 1.6;
  const boundingBox = {
    lamin: Number((airport.latitude - delta).toFixed(4)),
    lomin: Number((airport.longitude - delta).toFixed(4)),
    lamax: Number((airport.latitude + delta).toFixed(4)),
    lomax: Number((airport.longitude + delta).toFixed(4))
  };
  const url = `https://opensky-network.org/api/states/all?lamin=${boundingBox.lamin}&lomin=${boundingBox.lomin}&lamax=${boundingBox.lamax}&lomax=${boundingBox.lomax}`;
  const headers = { Accept: "application/json" };
  if (process.env.OPENSKY_USERNAME && process.env.OPENSKY_PASSWORD) {
    const encoded = Buffer.from(
      `${process.env.OPENSKY_USERNAME}:${process.env.OPENSKY_PASSWORD}`
    ).toString("base64");
    headers.Authorization = `Basic ${encoded}`;
  }
  try {
    const resp = await fetchWithTimeout(url, { headers }, 8e3);
    if (!resp.ok) {
      throw new Error(`OpenSky HTTP ${resp.status}${resp.status === 429 ? " (rate limited)" : ""}`);
    }
    const json = await resp.json();
    const rawStates = json.states ?? [];
    const aircraft = rawStates.filter((s) => typeof s[5] === "number" && typeof s[6] === "number").slice(0, 80).map((s) => ({
      icao24: String(s[0] ?? ""),
      callsign: typeof s[1] === "string" && s[1].trim() ? s[1].trim() : null,
      originCountry: String(s[2] ?? "Unknown"),
      longitude: Number(s[5]),
      latitude: Number(s[6]),
      altitudeMeters: typeof s[7] === "number" ? Math.round(s[7]) : null,
      onGround: Boolean(s[8]),
      velocityMs: typeof s[9] === "number" ? Number(s[9].toFixed(1)) : null,
      headingDeg: typeof s[10] === "number" ? Math.round(s[10]) : null,
      lastContact: typeof s[4] === "number" ? new Date(s[4] * 1e3).toISOString() : now
    }));
    lastTelemetrySync.set(airport.id, now);
    const data = {
      airportId: airport.id,
      airportCode: airport.code,
      status: aircraft.length > 0 ? "AVAILABLE" : "EMPTY_AIRSPACE",
      source: "OpenSky Network API",
      fetchedAt: now,
      lastSuccessfulSync: now,
      isStale: false,
      aircraftCount: aircraft.length,
      aircraft,
      boundingBox,
      notice: aircraft.length > 0 ? "Live ADS-B state vectors from OpenSky Network. State vectors do not include commercial manifests or gate assignments." : "OpenSky responded with no airborne state vectors currently inside this bounding box.",
      errorMessage: null
    };
    telemetryCache.set(airport.id, { data, expiresAt: Date.now() + TELEMETRY_TTL_MS });
    return data;
  } catch (err) {
    const stale = cached?.data;
    if (stale) {
      return {
        ...stale,
        isStale: true,
        notice: "Showing last cached OpenSky state vectors; refresh failed.",
        errorMessage: err instanceof Error ? err.message : "OpenSky request failed"
      };
    }
    return {
      airportId: airport.id,
      airportCode: airport.code,
      status: "UNAVAILABLE",
      source: "OpenSky Network API",
      fetchedAt: now,
      lastSuccessfulSync: lastTelemetrySync.get(airport.id) ?? null,
      isStale: false,
      aircraftCount: 0,
      aircraft: [],
      boundingBox,
      notice: "Live OpenSky telemetry is unavailable right now. AeroNexus never invents aircraft GPS positions.",
      errorMessage: err instanceof Error ? err.message : "OpenSky request failed"
    };
  }
}

// server/services/geminiService.ts
import { GoogleGenAI } from "@google/genai";
var DEFAULT_PRIMARY_MODEL = "gemini-helium";
var DEFAULT_TIMEOUT_MS = 25e3;
var MAX_RETRIES = 2;
var cachedClient = null;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
  }
  return cachedClient;
}
function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}
async function withTimeout(promise, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)),
          timeoutMs
        );
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function isRetryableError(message) {
  const lower = message.toLowerCase();
  return lower.includes("429") || lower.includes("rate limit") || lower.includes("resource_exhausted") || lower.includes("503") || lower.includes("502") || lower.includes("500") || lower.includes("timeout") || lower.includes("temporarily unavailable");
}
async function testGeminiConnection(model = DEFAULT_PRIMARY_MODEL) {
  const start = Date.now();
  if (!isGeminiConfigured()) {
    return {
      connected: false,
      model,
      latencyMs: 0,
      message: "GEMINI_API_KEY is not set in the server environment."
    };
  }
  try {
    const ai = getClient();
    const interaction = await withTimeout(
      ai.interactions.create({
        model,
        input: "Reply with OK.",
        generation_config: { thinking_level: "minimal" },
        store: false
      }),
      12e3
    );
    const text = interaction.output_text?.trim() ?? "";
    return {
      connected: text.length > 0,
      model,
      latencyMs: Date.now() - start,
      message: text ? "Connection verified." : "Model returned an empty response."
    };
  } catch (err) {
    return {
      connected: false,
      model,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : "Connection failed."
    };
  }
}
async function generateStructuredJson(options) {
  const start = Date.now();
  const primary = options.primaryModel || DEFAULT_PRIMARY_MODEL;
  const modelsToTry = options.secondaryModel && options.secondaryModel !== primary ? [primary, options.secondaryModel] : [primary];
  if (!isGeminiConfigured()) {
    return {
      ok: false,
      error: "GEMINI_API_KEY is not configured on the server.",
      modelAttempted: primary,
      durationMs: Date.now() - start
    };
  }
  let lastError = "Unknown Gemini API error";
  const ai = getClient();
  for (const model of modelsToTry) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const generationConfig = model === "gemini-3.5-flash-lite" ? { thinking_level: "minimal" } : options.thinkingLevel ? { thinking_level: options.thinkingLevel } : { thinking_level: "low" };
        const interaction = await withTimeout(
          ai.interactions.create({
            model,
            input: options.prompt,
            system_instruction: options.systemInstruction,
            generation_config: generationConfig,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: options.jsonSchema
            },
            store: false
          }),
          DEFAULT_TIMEOUT_MS
        );
        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          throw new Error("Model returned an empty response payload.");
        }
        let parsedJson;
        try {
          parsedJson = JSON.parse(rawText);
        } catch {
          throw new Error("Model output was not valid JSON.");
        }
        const validated = options.zodSchema.safeParse(parsedJson);
        if (!validated.success) {
          throw new Error(
            `Schema validation failed: ${validated.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`
          );
        }
        return {
          ok: true,
          data: validated.data,
          modelUsed: model,
          durationMs: Date.now() - start
        };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < MAX_RETRIES && isRetryableError(lastError)) {
          await sleep(600 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  }
  return {
    ok: false,
    error: lastError,
    modelAttempted: modelsToTry[modelsToTry.length - 1],
    durationMs: Date.now() - start
  };
}

// server/services/twilioService.ts
function isTwilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM
  );
}
async function sendWhatsAppMessage(toPhone, body) {
  if (!isTwilioConfigured()) {
    return {
      configured: false,
      deliveryStatus: "NOT_CONFIGURED",
      providerMessageSid: null,
      providerNote: "Twilio WhatsApp credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM) are not configured. Record logged internally without claiming external delivery."
    };
  }
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;
  const formattedTo = toPhone.startsWith("whatsapp:") ? toPhone : `whatsapp:${toPhone}`;
  const formattedFrom = from.startsWith("whatsapp:") ? from : `whatsapp:${from}`;
  try {
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const form = new URLSearchParams({
      From: formattedFrom,
      To: formattedTo,
      Body: body
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8e3);
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: form.toString(),
        signal: controller.signal
      }
    );
    clearTimeout(timer);
    const json = await resp.json();
    if (!resp.ok || !json.sid) {
      return {
        configured: true,
        deliveryStatus: "FAILED",
        providerMessageSid: null,
        providerNote: json.message || `Twilio returned HTTP ${resp.status}`
      };
    }
    return {
      configured: true,
      deliveryStatus: "SENT",
      providerMessageSid: json.sid,
      providerNote: `Accepted by Twilio (${json.status || "queued"}). Final delivery requires webhook callback.`
    };
  } catch (err) {
    return {
      configured: true,
      deliveryStatus: "FAILED",
      providerMessageSid: null,
      providerNote: err instanceof Error ? err.message : "Twilio request failed."
    };
  }
}

// server/agents/pipeline.ts
var PROMPT_VERSION = "v1.0";
var NARRATIVE_JSON_SCHEMA = {
  type: "object",
  properties: {
    executive_summary: { type: "string" },
    key_findings: { type: "array", items: { type: "string" } },
    recommendations: { type: "array", items: { type: "string" } },
    risk_notes: { type: "array", items: { type: "string" } }
  },
  required: ["executive_summary", "key_findings", "recommendations", "risk_notes"]
};
var RECOVERY_JSON_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    impact_analysis: {
      type: "object",
      properties: {
        flight_impact: { type: "array", items: { type: "string" } },
        passenger_impact: { type: "array", items: { type: "string" } },
        gate_impact: { type: "array", items: { type: "string" } },
        baggage_impact: { type: "array", items: { type: "string" } },
        crew_impact: { type: "array", items: { type: "string" } }
      },
      required: [
        "flight_impact",
        "passenger_impact",
        "gate_impact",
        "baggage_impact",
        "crew_impact"
      ]
    },
    recommended_actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          action_id: { type: "string" },
          priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
          department: {
            type: "string",
            enum: ["FLIGHT_OPS", "PASSENGER", "GATE", "BAGGAGE", "CREW", "SECURITY"]
          },
          action: { type: "string" },
          reason: { type: "string" },
          requires_human_approval: { type: "boolean" },
          status: { type: "string", enum: ["PENDING_APPROVAL"] }
        },
        required: [
          "action_id",
          "priority",
          "department",
          "action",
          "reason",
          "requires_human_approval",
          "status"
        ]
      }
    },
    operational_risks: { type: "array", items: { type: "string" } },
    assumptions: { type: "array", items: { type: "string" } },
    missing_information: { type: "array", items: { type: "string" } },
    human_approval_required: { type: "boolean" }
  },
  required: [
    "summary",
    "impact_analysis",
    "recommended_actions",
    "operational_risks",
    "assumptions",
    "missing_information",
    "human_approval_required"
  ]
};
function createInitialLog(executionId, agentName, sequenceOrder) {
  return {
    id: generateId("LOG"),
    executionId,
    agentName,
    sequenceOrder,
    status: "PENDING",
    startTime: (/* @__PURE__ */ new Date()).toISOString(),
    completionTime: null,
    durationMs: null,
    modelUsed: null,
    promptVersion: PROMPT_VERSION,
    summary: "Queued for sequential execution",
    inputMetadata: {},
    outputFindings: {},
    errorMessage: null
  };
}
async function startSixAgentWorkflow(disruptionId, triggeredBy) {
  const db = getDb();
  const disruption = db.disruptions.find((d) => d.id === disruptionId);
  if (!disruption) {
    throw new Error(`Disruption ${disruptionId} not found.`);
  }
  const flight = db.flights.find((f) => f.id === disruption.flightId);
  if (!flight) {
    throw new Error(`Flight ${disruption.flightId} not found.`);
  }
  const airport = db.airports.find((a) => a.id === disruption.airportId);
  if (!airport) {
    throw new Error(`Airport ${disruption.airportId} not found.`);
  }
  const executionId = generateId("EXE");
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  const sequence = [
    "FLIGHT_DELAY_AGENT",
    "PASSENGER_AGENT",
    "GATE_AGENT",
    "BAGGAGE_AGENT",
    "CREW_AGENT",
    "RESOLUTION_AGENT"
  ];
  const run = {
    executionId,
    disruptionId: disruption.id,
    flightId: flight.id,
    airportId: airport.id,
    airportCode: airport.code,
    status: "RUNNING",
    startedAt,
    completedAt: null,
    triggeredBy,
    recoveryId: null,
    errorMessage: null,
    dataSources: [
      `Digital Twin Store (${flight.dataSource})`,
      "Deterministic Constraint Engines",
      "Open-Meteo API (when available)",
      `Gemini API (${db.settings.geminiModelPrimary})`
    ],
    state: {
      flight_analysis: null,
      passenger_analysis: null,
      gate_analysis: null,
      baggage_analysis: null,
      crew_analysis: null,
      resolution_analysis: null
    },
    logs: sequence.map((name, idx) => createInitialLog(executionId, name, idx + 1))
  };
  disruption.status = "ANALYZING";
  db.agentRuns.unshift(run);
  if (db.agentRuns.length > 60) {
    db.agentRuns = db.agentRuns.slice(0, 60);
  }
  saveDb();
  addAuditLog({
    actorId: null,
    actorEmail: triggeredBy,
    actorRole: "OPERATOR",
    action: "AGENT_WORKFLOW_STARTED",
    category: "AGENT",
    resourceType: "DISRUPTION",
    resourceId: disruption.id,
    details: `Started six-agent pipeline ${executionId} for ${flight.flightNumber} (${airport.code}).`,
    outcome: "SUCCESS"
  });
  void executePipelineSteps(run, disruption).catch((err) => {
    run.status = "FAILED";
    run.errorMessage = err instanceof Error ? err.message : String(err);
    run.completedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveDb();
  });
  return run;
}
async function executePipelineSteps(run, disruption) {
  const db = getDb();
  const flight = db.flights.find((f) => f.id === disruption.flightId);
  const airport = db.airports.find((a) => a.id === disruption.airportId);
  const primaryModel = db.settings.geminiModelPrimary || "gemini-helium";
  const secondaryModel = db.settings.geminiModelSecondary || "gemini-3.5-flash-lite";
  const getLog = (name) => run.logs.find((l) => l.agentName === name);
  const aiErrors = [];
  const weather = await getAirportWeather(airport);
  const log1 = getLog("FLIGHT_DELAY_AGENT");
  const t1 = Date.now();
  log1.status = "RUNNING";
  log1.startTime = (/* @__PURE__ */ new Date()).toISOString();
  log1.summary = "Analyzing schedule deviation and downstream aircraft dependencies";
  saveDb();
  const downstreamFlight = flight.downstreamFlightId ? db.flights.find((f) => f.id === flight.downstreamFlightId) : void 0;
  const computedSeverity = flight.status === "CANCELLED" || flight.status === "DIVERTED" ? "CRITICAL" : classifyDelaySeverity(flight.delayMinutes, db.settings.delayThresholds) ?? disruption.severity;
  const flightDeterministic = {
    flightNumber: flight.flightNumber,
    route: `${flight.originCode} \u2192 ${flight.destinationCode}`,
    aircraftType: flight.aircraftType,
    aircraftRegistration: flight.aircraftRegistration ?? "Not recorded",
    status: flight.status,
    delayMinutes: flight.delayMinutes,
    severity: computedSeverity,
    downstreamFlight: downstreamFlight ? `${downstreamFlight.flightNumber} (${downstreamFlight.originCode}\u2192${downstreamFlight.destinationCode})` : "None linked",
    weatherContext: weather.status === "AVAILABLE" ? `${weather.conditionLabel}, ${weather.temperatureC ?? "N/A"}\xB0C, wind ${weather.windSpeedKmh ?? "N/A"} km/h (Risk: ${weather.operationalRisk})` : "Open-Meteo weather unavailable",
    dataSource: flight.dataSource
  };
  log1.inputMetadata = {
    flightId: flight.id,
    delayMinutes: flight.delayMinutes,
    weatherAvailable: weather.status === "AVAILABLE"
  };
  const agent1Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: "low",
    systemInstruction: "You are the AeroNexus Flight Delay Agent. Analyze only the provided factual flight data. Never fabricate live data or claim weather caused a delay without evidence. Be concise.",
    prompt: `Analyze this flight disruption:
${JSON.stringify(flightDeterministic, null, 2)}
Disruption description: ${disruption.description}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema
  });
  log1.completionTime = (/* @__PURE__ */ new Date()).toISOString();
  log1.durationMs = Date.now() - t1;
  if (agent1Ai.ok) {
    log1.status = "COMPLETED";
    log1.modelUsed = agent1Ai.modelUsed;
    log1.summary = agent1Ai.data.executive_summary;
    log1.outputFindings = { deterministic: flightDeterministic, ai: agent1Ai.data };
    run.state.flight_analysis = log1.outputFindings;
  } else {
    aiErrors.push(`Flight Delay Agent: ${agent1Ai.error}`);
    log1.status = "FAILED";
    log1.modelUsed = agent1Ai.modelAttempted;
    log1.errorMessage = agent1Ai.error;
    log1.summary = "Gemini synthesis failed; deterministic delay calculations preserved.";
    log1.outputFindings = { deterministic: flightDeterministic, ai: null };
    run.state.flight_analysis = log1.outputFindings;
  }
  saveDb();
  const log2 = getLog("PASSENGER_AGENT");
  const t2 = Date.now();
  log2.status = "RUNNING";
  log2.startTime = (/* @__PURE__ */ new Date()).toISOString();
  log2.summary = "Evaluating affected manifest, connection risks, and special assistance";
  saveDb();
  const paxEval = evaluatePassengerImpact(
    flight,
    db.passengers,
    db.settings.connectionRiskThresholdMinutes
  );
  const paxDeterministic = {
    totalAffected: paxEval.totalAffected,
    connectingCount: paxEval.connectingCount,
    missedConnectionRiskCount: paxEval.missedConnectionRiskCount,
    specialAssistanceCount: paxEval.specialAssistanceCount,
    specialAssistanceTypes: paxEval.specialAssistancePassengers.map((p) => p.specialAssistance),
    rebookingEligibleCount: paxEval.rebookingEligibleCount,
    connectionThresholdMinutes: db.settings.connectionRiskThresholdMinutes,
    note: "Never invent seat availability or confirmed bookings."
  };
  log2.inputMetadata = {
    flightId: flight.id,
    manifestCount: paxEval.totalAffected,
    thresholdMinutes: db.settings.connectionRiskThresholdMinutes
  };
  const agent2Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: "low",
    systemInstruction: "You are the AeroNexus Passenger Agent. Prioritize vulnerable passengers and missed-connection risks based strictly on the provided counts. Never invent seat inventory or confirmed rebookings.",
    prompt: `Flight ${flight.flightNumber} (${flight.status}, delay ${flight.delayMinutes}m) passenger impact:
${JSON.stringify(paxDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema
  });
  log2.completionTime = (/* @__PURE__ */ new Date()).toISOString();
  log2.durationMs = Date.now() - t2;
  if (agent2Ai.ok) {
    log2.status = "COMPLETED";
    log2.modelUsed = agent2Ai.modelUsed;
    log2.summary = agent2Ai.data.executive_summary;
    log2.outputFindings = { deterministic: paxDeterministic, ai: agent2Ai.data };
    run.state.passenger_analysis = log2.outputFindings;
  } else {
    aiErrors.push(`Passenger Agent: ${agent2Ai.error}`);
    log2.status = "FAILED";
    log2.modelUsed = agent2Ai.modelAttempted;
    log2.errorMessage = agent2Ai.error;
    log2.summary = "Gemini synthesis failed; deterministic passenger impact preserved.";
    log2.outputFindings = { deterministic: paxDeterministic, ai: null };
    run.state.passenger_analysis = log2.outputFindings;
  }
  saveDb();
  const log3 = getLog("GATE_AGENT");
  const t3 = Date.now();
  log3.status = "RUNNING";
  log3.startTime = (/* @__PURE__ */ new Date()).toISOString();
  log3.summary = "Checking deterministic gate conflicts and aircraft compatibility";
  saveDb();
  const currentGate = db.gates.find((g) => g.id === flight.gateId);
  const airportGates = db.gates.filter((g) => g.airportId === airport.id);
  const conflicts = detectGateConflicts(db.flights, airportGates).filter(
    (c) => c.conflictingFlightIds.includes(flight.id)
  );
  const alternatives = findAlternativeGates(flight, db.gates, db.flights);
  const gateDeterministic = {
    currentGate: currentGate ? `${currentGate.gateNumber} (Terminal ${currentGate.terminal}, ${currentGate.availabilityStatus})` : "Unassigned",
    aircraftType: flight.aircraftType,
    conflictsFound: conflicts.length,
    conflictDetails: conflicts.map((c) => c.reason),
    compatibleAlternativeGates: alternatives.map(
      (g) => `${g.gateNumber} (T${g.terminal.replace(/^T/, "")}, ${g.availabilityStatus})`
    )
  };
  log3.inputMetadata = {
    flightId: flight.id,
    airportGatesChecked: airportGates.length,
    conflictsFound: conflicts.length
  };
  const agent3Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: "low",
    systemInstruction: "You are the AeroNexus Gate Agent. Use strictly the deterministic gate conflict results and compatible alternative gate list provided. Never invent non-existent gates.",
    prompt: `Gate evaluation for ${flight.flightNumber} at ${airport.code}:
${JSON.stringify(gateDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema
  });
  log3.completionTime = (/* @__PURE__ */ new Date()).toISOString();
  log3.durationMs = Date.now() - t3;
  if (agent3Ai.ok) {
    log3.status = "COMPLETED";
    log3.modelUsed = agent3Ai.modelUsed;
    log3.summary = agent3Ai.data.executive_summary;
    log3.outputFindings = { deterministic: gateDeterministic, ai: agent3Ai.data };
    run.state.gate_analysis = log3.outputFindings;
  } else {
    aiErrors.push(`Gate Agent: ${agent3Ai.error}`);
    log3.status = "FAILED";
    log3.modelUsed = agent3Ai.modelAttempted;
    log3.errorMessage = agent3Ai.error;
    log3.summary = "Gemini synthesis failed; deterministic gate compatibility preserved.";
    log3.outputFindings = { deterministic: gateDeterministic, ai: null };
    run.state.gate_analysis = log3.outputFindings;
  }
  saveDb();
  const log4 = getLog("BAGGAGE_AGENT");
  const t4 = Date.now();
  log4.status = "RUNNING";
  log4.startTime = (/* @__PURE__ */ new Date()).toISOString();
  log4.summary = "Assessing baggage tags, transfer risks, and exception queues";
  saveDb();
  const bagEval = evaluateBaggageImpact(flight, db.baggage);
  const bagDeterministic = {
    totalAffectedBags: bagEval.totalAffected,
    transferBags: bagEval.transferCount,
    delayedOrExceptionBags: bagEval.delayedOrExceptionCount,
    atRiskCount: bagEval.atRiskCount,
    flaggedTags: bagEval.bags.filter((b) => b.atRisk || b.currentStatus === "Exception" || b.currentStatus === "Delayed").map((b) => `${b.baggageTag} (${b.currentStatus} at ${b.handlingLocation})`)
  };
  log4.inputMetadata = { flightId: flight.id, baggageCount: bagEval.totalAffected };
  const agent4Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: "low",
    systemInstruction: "You are the AeroNexus Baggage Agent. Never invent baggage scan events or claim baggage was already transferred without evidence. Recommend clear ramp/BHS coordination.",
    prompt: `Baggage analysis for ${flight.flightNumber}:
${JSON.stringify(bagDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema
  });
  log4.completionTime = (/* @__PURE__ */ new Date()).toISOString();
  log4.durationMs = Date.now() - t4;
  if (agent4Ai.ok) {
    log4.status = "COMPLETED";
    log4.modelUsed = agent4Ai.modelUsed;
    log4.summary = agent4Ai.data.executive_summary;
    log4.outputFindings = { deterministic: bagDeterministic, ai: agent4Ai.data };
    run.state.baggage_analysis = log4.outputFindings;
  } else {
    aiErrors.push(`Baggage Agent: ${agent4Ai.error}`);
    log4.status = "FAILED";
    log4.modelUsed = agent4Ai.modelAttempted;
    log4.errorMessage = agent4Ai.error;
    log4.summary = "Gemini synthesis failed; deterministic baggage risk findings preserved.";
    log4.outputFindings = { deterministic: bagDeterministic, ai: null };
    run.state.baggage_analysis = log4.outputFindings;
  }
  saveDb();
  const log5 = getLog("CREW_AGENT");
  const t5 = Date.now();
  log5.status = "RUNNING";
  log5.startTime = (/* @__PURE__ */ new Date()).toISOString();
  log5.summary = "Validating simulated duty limits, rest periods, and qualifications";
  saveDb();
  const assignedCrew = db.crew.filter((c) => c.assignedFlightId === flight.id);
  const crewWarnings = evaluateCrewConstraints(
    assignedCrew,
    db.flights,
    db.settings.crewSimulationLimits
  );
  const qualifiedStandby = db.crew.filter(
    (c) => c.baseAirportId === airport.id && c.availability === "AVAILABLE" && c.qualifications.includes(flight.aircraftType)
  );
  const crewDeterministic = {
    assignedCrewCount: assignedCrew.length,
    assignedCrew: assignedCrew.map(
      (c) => `${c.name} (${c.role}, ${c.availability}, duty ${c.dutyHoursElapsed}h/${c.maxDutyHoursLimit}h)`
    ),
    dutyWarnings: crewWarnings.map((w) => `[${w.severity}] ${w.name}: ${w.reason}`),
    qualifiedStandbyCount: qualifiedStandby.length,
    qualifiedStandby: qualifiedStandby.map((c) => `${c.name} (${c.role})`),
    simulationAssumptionNote: `Max duty ${db.settings.crewSimulationLimits.maxDutyHours}h / min rest ${db.settings.crewSimulationLimits.minRestHours}h are configurable simulation assumptions, not statutory determinations.`
  };
  log5.inputMetadata = {
    flightId: flight.id,
    assignedCrewCount: assignedCrew.length,
    standbyAvailable: qualifiedStandby.length
  };
  const agent5Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: "low",
    systemInstruction: "You are the AeroNexus Crew Agent. Use the deterministic duty-time checks provided. Explicitly note that duty limits are simulation assumptions rather than regulatory compliance claims.",
    prompt: `Crew analysis for ${flight.flightNumber}:
${JSON.stringify(crewDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema
  });
  log5.completionTime = (/* @__PURE__ */ new Date()).toISOString();
  log5.durationMs = Date.now() - t5;
  if (agent5Ai.ok) {
    log5.status = "COMPLETED";
    log5.modelUsed = agent5Ai.modelUsed;
    log5.summary = agent5Ai.data.executive_summary;
    log5.outputFindings = { deterministic: crewDeterministic, ai: agent5Ai.data };
    run.state.crew_analysis = log5.outputFindings;
  } else {
    aiErrors.push(`Crew Agent: ${agent5Ai.error}`);
    log5.status = "FAILED";
    log5.modelUsed = agent5Ai.modelAttempted;
    log5.errorMessage = agent5Ai.error;
    log5.summary = "Gemini synthesis failed; deterministic crew checks preserved.";
    log5.outputFindings = { deterministic: crewDeterministic, ai: null };
    run.state.crew_analysis = log5.outputFindings;
  }
  saveDb();
  const log6 = getLog("RESOLUTION_AGENT");
  const t6 = Date.now();
  log6.status = "RUNNING";
  log6.startTime = (/* @__PURE__ */ new Date()).toISOString();
  log6.summary = "Synthesizing coordinated recovery plan and validating constraints";
  saveDb();
  const consolidatedContext = {
    flight: flightDeterministic,
    passengers: paxDeterministic,
    gates: gateDeterministic,
    baggage: bagDeterministic,
    crew: crewDeterministic,
    disruption: {
      id: disruption.id,
      type: disruption.disruptionType,
      severity: computedSeverity,
      description: disruption.description,
      isSimulated: disruption.isSimulated
    }
  };
  const resolutionAi = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: "medium",
    systemInstruction: "You are the AeroNexus Resolution Agent (Agent 6). Combine findings from Agents 1\u20135 into a strictly valid JSON recovery plan requiring human approval. Never invent seat availability, gate numbers, or crew names not present in the context. Mark every operational action status as PENDING_APPROVAL and requires_human_approval as true.",
    prompt: `Produce a coordinated recovery plan for:
${JSON.stringify(consolidatedContext, null, 2)}`,
    jsonSchema: RECOVERY_JSON_SCHEMA,
    zodSchema: RecoveryPlanOutputZodSchema
  });
  const recoveryId = generateId("REC");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  log6.completionTime = now;
  log6.durationMs = Date.now() - t6;
  let recoveryPlan;
  if (resolutionAi.ok) {
    log6.status = "COMPLETED";
    log6.modelUsed = resolutionAi.modelUsed;
    log6.summary = resolutionAi.data.summary;
    log6.outputFindings = resolutionAi.data;
    run.state.resolution_analysis = resolutionAi.data;
    recoveryPlan = {
      recovery_id: recoveryId,
      execution_id: run.executionId,
      disruption_id: disruption.id,
      flight_id: flight.id,
      flight_number: flight.flightNumber,
      airport_id: airport.id,
      airport_code: airport.code,
      disruption_type: disruption.disruptionType,
      severity: computedSeverity,
      ...resolutionAi.data,
      human_approval_required: true,
      // Always enforce human approval
      ai_synthesis_status: "COMPLETED",
      ai_error: null,
      model_used: resolutionAi.modelUsed,
      approval_status: "PENDING_APPROVAL",
      approved_by: null,
      approved_at: null,
      approval_notes: null,
      is_simulated: disruption.isSimulated,
      created_at: now,
      updated_at: now
    };
  } else {
    aiErrors.push(`Resolution Agent: ${resolutionAi.error}`);
    log6.status = "FAILED";
    log6.modelUsed = resolutionAi.modelAttempted;
    log6.errorMessage = resolutionAi.error;
    log6.summary = "AI recovery synthesis failed; deterministic impact summary recorded as incomplete.";
    log6.outputFindings = { ai_error: resolutionAi.error, deterministic_snapshot: consolidatedContext };
    run.state.resolution_analysis = log6.outputFindings;
    recoveryPlan = {
      recovery_id: recoveryId,
      execution_id: run.executionId,
      disruption_id: disruption.id,
      flight_id: flight.id,
      flight_number: flight.flightNumber,
      airport_id: airport.id,
      airport_code: airport.code,
      disruption_type: disruption.disruptionType,
      severity: computedSeverity,
      summary: `AI synthesis unavailable (${resolutionAi.error}). Deterministic operational findings preserved for manual operator review.`,
      impact_analysis: {
        flight_impact: [
          `${flight.flightNumber} (${flight.originCode} \u2192 ${flight.destinationCode}) status ${flight.status}, delay ${flight.delayMinutes} min.`
        ],
        passenger_impact: [
          `${paxEval.totalAffected} passenger(s) on manifest; ${paxEval.missedConnectionRiskCount} flagged for connection risk; ${paxEval.specialAssistanceCount} special assistance.`
        ],
        gate_impact: [
          conflicts.length > 0 ? `${conflicts.length} deterministic gate conflict(s) detected.` : `No gate conflict detected at ${gateDeterministic.currentGate}.`
        ],
        baggage_impact: [
          `${bagEval.atRiskCount} of ${bagEval.totalAffected} baggage record(s) flagged at risk.`
        ],
        crew_impact: [
          crewWarnings.length > 0 ? `${crewWarnings.length} simulated duty/availability warning(s) flagged.` : `No simulated crew duty warnings flagged.`
        ]
      },
      recommended_actions: [
        {
          action_id: "ACT-DET-001",
          priority: computedSeverity,
          department: "FLIGHT_OPS",
          action: "Perform manual recovery review using deterministic agent metrics above.",
          reason: "Gemini AI synthesis failed during this run; automated plan generation was halted honestly.",
          requires_human_approval: true,
          status: "PENDING_APPROVAL"
        }
      ],
      operational_risks: aiErrors,
      assumptions: [
        "Deterministic calculations executed without AI narrative fabrication.",
        "Crew duty limits represent configurable simulation assumptions."
      ],
      missing_information: [
        "Gemini AI synthesis output could not be completed during this execution."
      ],
      human_approval_required: true,
      ai_synthesis_status: "FAILED_FALLBACK_DETERMINISTIC",
      ai_error: resolutionAi.error,
      model_used: resolutionAi.modelAttempted,
      approval_status: "INCOMPLETE",
      approved_by: null,
      approved_at: null,
      approval_notes: null,
      is_simulated: disruption.isSimulated,
      created_at: now,
      updated_at: now
    };
  }
  db.recoveryPlans.unshift(recoveryPlan);
  if (db.recoveryPlans.length > 60) {
    db.recoveryPlans = db.recoveryPlans.slice(0, 60);
  }
  run.recoveryId = recoveryId;
  run.completedAt = now;
  const anyFailure = run.logs.some((l) => l.status === "FAILED");
  run.status = anyFailure ? "FAILED" : "COMPLETED";
  run.errorMessage = aiErrors.length > 0 ? aiErrors.join(" | ") : null;
  disruption.status = anyFailure ? "ACTIVE" : "RECOVERY_PENDING";
  disruption.updatedAt = now;
  saveDb();
  addAuditLog({
    actorId: null,
    actorEmail: run.triggeredBy,
    actorRole: "SYSTEM",
    action: anyFailure ? "AGENT_WORKFLOW_INCOMPLETE" : "AGENT_WORKFLOW_COMPLETED",
    category: "AGENT",
    resourceType: "RECOVERY_PLAN",
    resourceId: recoveryId,
    details: anyFailure ? `Workflow ${run.executionId} finished with errors: ${run.errorMessage}` : `Workflow ${run.executionId} completed all 6 agents and generated recovery plan ${recoveryId}.`,
    outcome: anyFailure ? "WARNING" : "SUCCESS"
  });
}

// server/routes/api.ts
var apiRouter = Router();
apiRouter.get("/health", (_req, res) => {
  const db = getDb();
  res.json({
    status: "ok",
    service: "AeroNexus API",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    airportsConfigured: db.airports.length,
    integrations: {
      geminiConfigured: isGeminiConfigured(),
      twilioConfigured: isTwilioConfigured(),
      openSkyCredentialsConfigured: Boolean(
        process.env.OPENSKY_USERNAME && process.env.OPENSKY_PASSWORD
      ),
      openMeteo: "public-no-key-required"
    },
    adminInitialized: db.users.some((u) => u.role === "ADMIN") || Boolean(process.env.ADMIN_PASSCODE)
  });
});
apiRouter.get("/auth/bootstrap-status", (_req, res) => {
  const db = getDb();
  const hasAdminUser = db.users.some((u) => u.role === "ADMIN");
  res.json({
    needsAdminSetup: !hasAdminUser && !process.env.ADMIN_PASSCODE,
    userCount: db.users.length
  });
});
apiRouter.post("/auth/bootstrap-admin", rateLimit(10, 6e4), (req, res) => {
  const db = getDb();
  if (db.users.some((u) => u.role === "ADMIN") || process.env.ADMIN_PASSCODE) {
    res.status(409).json({
      error: "Administrator account is already configured. Please sign in instead."
    });
    return;
  }
  const parsed = AdminBootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid setup input." });
    return;
  }
  const { name, email, password } = parsed.data;
  const { hash, salt } = hashPassword(password);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const user = {
    id: generateId("USR"),
    email: email.toLowerCase(),
    name,
    role: "ADMIN",
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: now
  };
  db.users.push(user);
  saveDb();
  const token = createSession(user);
  addAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: "ADMIN",
    action: "ADMIN_BOOTSTRAP_COMPLETE",
    category: "AUTH",
    resourceType: "USER",
    resourceId: user.id,
    details: "Initial administrator account claimed and locked.",
    outcome: "SUCCESS"
  });
  res.status(201).json({ token, user: toSafeUser(user) });
});
apiRouter.post("/auth/login", rateLimit(20, 6e4), (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide a valid email and password." });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  let user = db.users.find((u) => u.email === email);
  if (!user && !db.users.some((u) => u.role === "ADMIN") && process.env.ADMIN_PASSCODE) {
    const provided = Buffer.from(parsed.data.password, "utf-8");
    const configured = Buffer.from(process.env.ADMIN_PASSCODE, "utf-8");
    if (provided.length === configured.length && crypto3.timingSafeEqual(provided, configured)) {
      const { hash, salt } = hashPassword(parsed.data.password);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      user = {
        id: generateId("USR"),
        email,
        name: email.split("@")[0] || "Administrator",
        role: "ADMIN",
        passwordHash: hash,
        passwordSalt: salt,
        createdAt: now,
        lastLoginAt: now
      };
      db.users.push(user);
      saveDb();
      addAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: "ADMIN",
        action: "ADMIN_PASSCODE_BOOTSTRAP",
        category: "AUTH",
        resourceType: "USER",
        resourceId: user.id,
        details: "Administrator account initialized via configured ADMIN_PASSCODE.",
        outcome: "SUCCESS"
      });
    }
  }
  if (!user || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
    addAuditLog({
      actorId: user?.id ?? null,
      actorEmail: email,
      actorRole: user?.role ?? "VIEWER",
      action: "LOGIN_FAILED",
      category: "AUTH",
      resourceType: "USER",
      resourceId: user?.id ?? null,
      details: "Invalid email or password supplied.",
      outcome: "FAILURE"
    });
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }
  user.lastLoginAt = (/* @__PURE__ */ new Date()).toISOString();
  saveDb();
  const token = createSession(user);
  addAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: "LOGIN_SUCCESS",
    category: "AUTH",
    resourceType: "USER",
    resourceId: user.id,
    details: `User signed in with role ${user.role}.`,
    outcome: "SUCCESS"
  });
  res.json({ token, user: toSafeUser(user) });
});
apiRouter.post("/auth/register", rateLimit(10, 6e4), (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid registration data." });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }
  const { hash, salt } = hashPassword(parsed.data.password);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const user = {
    id: generateId("USR"),
    email,
    name: parsed.data.name,
    role: "VIEWER",
    // Self-registration always grants least-privilege VIEWER role
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: now
  };
  db.users.push(user);
  saveDb();
  const token = createSession(user);
  addAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: "VIEWER",
    action: "USER_REGISTERED",
    category: "AUTH",
    resourceType: "USER",
    resourceId: user.id,
    details: "New viewer account registered.",
    outcome: "SUCCESS"
  });
  res.status(201).json({ token, user: toSafeUser(user) });
});
apiRouter.post("/auth/logout", (req, res) => {
  deleteSession(extractBearerToken(req));
  res.json({ ok: true });
});
apiRouter.get("/auth/me", requireAuth, (req, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  res.json({ user: toSafeUser(user) });
});
apiRouter.get("/auth/users", requireAuth, requireRole("ADMIN"), (_req, res) => {
  const db = getDb();
  res.json({ users: db.users.map(toSafeUser) });
});
apiRouter.post("/auth/users", requireAuth, requireRole("ADMIN"), (req, res) => {
  const parsed = CreateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid user data." });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: "Email already exists." });
    return;
  }
  const { hash, salt } = hashPassword(parsed.data.password);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const newUser = {
    id: generateId("USR"),
    email,
    name: parsed.data.name,
    role: parsed.data.role,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: null
  };
  db.users.push(newUser);
  saveDb();
  addAuditLog({
    actorId: req.authUser.userId,
    actorEmail: req.authUser.email,
    actorRole: req.authUser.role,
    action: "USER_CREATED",
    category: "SETTINGS",
    resourceType: "USER",
    resourceId: newUser.id,
    details: `Created user ${newUser.email} with role ${newUser.role}.`,
    outcome: "SUCCESS"
  });
  res.status(201).json({ user: toSafeUser(newUser) });
});
apiRouter.get("/checkin/verify/:token", (req, res) => {
  const db = getDb();
  const pax = db.passengers.find((p) => p.checkInToken === req.params.token);
  if (!pax) {
    res.status(404).json({ error: "Invalid or expired check-in token." });
    return;
  }
  const flight = db.flights.find((f) => f.id === pax.flightId);
  res.json({
    valid: true,
    demoOnly: true,
    bookingReference: pax.bookingReference,
    boardingStatus: pax.boardingStatus,
    seatNumber: pax.seatNumber,
    flightNumber: flight?.flightNumber ?? "Unknown",
    route: flight ? `${flight.originCode} \u2192 ${flight.destinationCode}` : "Unknown",
    checkedInAt: pax.checkedInAt,
    notice: "Demonstration QR check-in only \u2014 not connected to live airline DCS."
  });
});
apiRouter.use(requireAuth);
apiRouter.get("/airports", (_req, res) => {
  const db = getDb();
  const enriched = db.airports.map((a) => {
    const flights = db.flights.filter((f) => f.airportId === a.id);
    const gates = db.gates.filter((g) => g.airportId === a.id);
    const disruptions = db.disruptions.filter((d) => d.airportId === a.id && d.status !== "RESET" && d.status !== "RESOLVED");
    return {
      ...a,
      stats: {
        totalFlights: flights.length,
        delayedFlights: flights.filter((f) => f.status === "DELAYED").length,
        cancelledFlights: flights.filter((f) => f.status === "CANCELLED").length,
        activeDisruptions: disruptions.length,
        availableGates: gates.filter((g) => g.availabilityStatus === "AVAILABLE").length,
        totalGates: gates.length
      }
    };
  });
  res.json({ airports: enriched });
});
apiRouter.get("/airports/:id", (req, res) => {
  const db = getDb();
  const airport = db.airports.find((a) => a.id === req.params.id || a.code === req.params.id.toUpperCase());
  if (!airport) {
    res.status(404).json({ error: "Airport not found." });
    return;
  }
  res.json({ airport });
});
apiRouter.post("/airports", requireRole("ADMIN"), (req, res) => {
  const parsed = CreateAirportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid airport data." });
    return;
  }
  const db = getDb();
  if (db.airports.some((a) => a.code === parsed.data.code)) {
    res.status(409).json({ error: `Airport code ${parsed.data.code} already exists.` });
    return;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const airport = {
    id: `APT-${parsed.data.code}`,
    ...parsed.data,
    operationalStatus: "OPERATIONAL",
    dataSource: "REAL",
    createdAt: now,
    updatedAt: now
  };
  db.airports.push(airport);
  saveDb();
  addAuditLog({
    actorId: req.authUser.userId,
    actorEmail: req.authUser.email,
    actorRole: req.authUser.role,
    action: "AIRPORT_REGISTERED",
    category: "DATA_SYNC",
    resourceType: "AIRPORT",
    resourceId: airport.id,
    details: `Registered airport ${airport.code} \u2014 ${airport.name}.`,
    outcome: "SUCCESS"
  });
  res.status(201).json({ airport });
});
apiRouter.get("/airports/:id/statistics", (req, res) => {
  const db = getDb();
  const airport = db.airports.find((a) => a.id === req.params.id || a.code === req.params.id.toUpperCase());
  if (!airport) {
    res.status(404).json({ error: "Airport not found." });
    return;
  }
  const flights = db.flights.filter((f) => f.airportId === airport.id);
  const flightIds = new Set(flights.map((f) => f.id));
  const gates = db.gates.filter((g) => g.airportId === airport.id);
  const crew = db.crew.filter((c) => c.baseAirportId === airport.id);
  const disruptions = db.disruptions.filter(
    (d) => d.airportId === airport.id && d.status !== "RESET" && d.status !== "RESOLVED"
  );
  const impactedFlightIds = new Set(disruptions.map((d) => d.flightId));
  const affectedPassengers = db.passengers.filter((p) => impactedFlightIds.has(p.flightId));
  const affectedBaggage = db.baggage.filter((b) => flightIds.has(b.flightId) && b.atRisk);
  res.json({
    airportId: airport.id,
    airportCode: airport.code,
    dataNotice: "Operational schedules, manifests, gates, baggage, and crew are clearly labeled synthetic demonstration records.",
    totalFlights: flights.length,
    activeFlights: flights.filter((f) => ["BOARDING", "IN_FLIGHT", "DEPARTED", "SCHEDULED"].includes(f.status)).length,
    delayedFlights: flights.filter((f) => f.status === "DELAYED").length,
    cancelledFlights: flights.filter((f) => f.status === "CANCELLED").length,
    divertedFlights: flights.filter((f) => f.status === "DIVERTED").length,
    landedFlights: flights.filter((f) => f.status === "LANDED").length,
    activeDisruptions: disruptions.length,
    affectedPassengers: affectedPassengers.length,
    atRiskBaggage: affectedBaggage.length,
    availableGates: gates.filter((g) => g.availabilityStatus === "AVAILABLE").length,
    totalGates: gates.length,
    gateConflicts: gates.filter((g) => g.hasConflict).length,
    availableCrew: crew.filter((c) => c.availability === "AVAILABLE").length,
    totalCrew: crew.length,
    crewWarnings: crew.filter((c) => c.hasDutyWarning).length
  });
});
apiRouter.get("/dashboard/summary", (req, res) => {
  const db = getDb();
  const airportFilter = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  const flights = airportFilter ? db.flights.filter((f) => f.airportId === airportFilter) : db.flights;
  const flightIds = new Set(flights.map((f) => f.id));
  const gates = airportFilter ? db.gates.filter((g) => g.airportId === airportFilter) : db.gates;
  const crew = airportFilter ? db.crew.filter((c) => c.baseAirportId === airportFilter) : db.crew;
  const disruptions = (airportFilter ? db.disruptions.filter((d) => d.airportId === airportFilter) : db.disruptions).filter((d) => d.status !== "RESET" && d.status !== "RESOLVED");
  const impactedFlightIds = new Set(disruptions.map((d) => d.flightId));
  const affectedPassengers = db.passengers.filter((p) => impactedFlightIds.has(p.flightId)).length;
  const statusCounts = {};
  for (const f of flights) {
    statusCounts[f.status] = (statusCounts[f.status] || 0) + 1;
  }
  const severityCounts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const d of disruptions) {
    severityCounts[d.severity] = (severityCounts[d.severity] || 0) + 1;
  }
  const recoveryPlans = airportFilter ? db.recoveryPlans.filter((r) => r.airport_id === airportFilter) : db.recoveryPlans;
  const agentRuns = airportFilter ? db.agentRuns.filter((r) => r.airportId === airportFilter) : db.agentRuns;
  res.json({
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    airportFilter: airportFilter ?? "ALL",
    kpis: {
      totalFlights: flights.length,
      activeFlights: flights.filter((f) => ["SCHEDULED", "BOARDING", "IN_FLIGHT", "DEPARTED"].includes(f.status)).length,
      delayedFlights: flights.filter((f) => f.status === "DELAYED").length,
      cancelledFlights: flights.filter((f) => f.status === "CANCELLED").length,
      activeDisruptions: disruptions.length,
      affectedPassengers,
      availableGates: gates.filter((g) => g.availabilityStatus === "AVAILABLE").length,
      totalGates: gates.length,
      availableCrew: crew.filter((c) => c.availability === "AVAILABLE").length,
      totalCrew: crew.length,
      atRiskBaggage: db.baggage.filter((b) => flightIds.has(b.flightId) && b.atRisk).length
    },
    statusCounts,
    severityCounts,
    recentDisruptions: disruptions.slice(0, 6),
    recentAgentRuns: agentRuns.slice(0, 5),
    recoverySummary: {
      total: recoveryPlans.length,
      pendingApproval: recoveryPlans.filter((r) => r.approval_status === "PENDING_APPROVAL").length,
      approved: recoveryPlans.filter((r) => r.approval_status === "APPROVED").length,
      rejected: recoveryPlans.filter((r) => r.approval_status === "REJECTED").length,
      incomplete: recoveryPlans.filter((r) => r.approval_status === "INCOMPLETE").length
    },
    delayByFlight: flights.filter((f) => f.delayMinutes > 0).sort((a, b) => b.delayMinutes - a.delayMinutes).slice(0, 8).map((f) => ({ flightNumber: f.flightNumber, delayMinutes: f.delayMinutes }))
  });
});
apiRouter.get("/flights", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  const status = typeof req.query.status === "string" && req.query.status !== "ALL" ? req.query.status.toUpperCase() : null;
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy : "scheduledDeparture";
  const sortDir = req.query.sortDir === "desc" ? -1 : 1;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  let list = [...db.flights];
  if (airportId) list = list.filter((f) => f.airportId === airportId);
  if (status) list = list.filter((f) => f.status === status);
  if (search) {
    list = list.filter(
      (f) => f.flightNumber.toLowerCase().includes(search) || f.airline.toLowerCase().includes(search) || f.originCode.toLowerCase().includes(search) || f.destinationCode.toLowerCase().includes(search) || (f.aircraftRegistration ?? "").toLowerCase().includes(search)
    );
  }
  list.sort((a, b) => {
    if (sortBy === "delayMinutes") return (a.delayMinutes - b.delayMinutes) * sortDir;
    if (sortBy === "flightNumber") return a.flightNumber.localeCompare(b.flightNumber) * sortDir;
    if (sortBy === "status") return a.status.localeCompare(b.status) * sortDir;
    return (new Date(a.scheduledDeparture).getTime() - new Date(b.scheduledDeparture).getTime()) * sortDir;
  });
  const total = list.length;
  const start = (page - 1) * limit;
  const paged = list.slice(start, start + limit);
  res.json({
    flights: paged,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
  });
});
apiRouter.get("/flights/live", async (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : db.airports[0]?.id;
  const airport = db.airports.find((a) => a.id === airportId || a.code === airportId?.toUpperCase());
  if (!airport) {
    res.status(404).json({ error: "Airport not found." });
    return;
  }
  const telemetry = await getAirportTelemetry(airport);
  res.json({
    airport: { id: airport.id, code: airport.code, name: airport.name },
    telemetry
  });
});
apiRouter.get("/flights/:id", (req, res) => {
  const db = getDb();
  const flight = db.flights.find((f) => f.id === req.params.id);
  if (!flight) {
    res.status(404).json({ error: "Flight not found." });
    return;
  }
  const paxEval = evaluatePassengerImpact(flight, db.passengers, db.settings.connectionRiskThresholdMinutes);
  const bagEval = evaluateBaggageImpact(flight, db.baggage);
  const assignedCrew = db.crew.filter((c) => c.assignedFlightId === flight.id);
  const gate = db.gates.find((g) => g.id === flight.gateId) ?? null;
  const alternativeGates = findAlternativeGates(flight, db.gates, db.flights);
  const disruptions = db.disruptions.filter((d) => d.flightId === flight.id);
  res.json({
    flight,
    gate,
    alternativeGates,
    passengerSummary: {
      total: paxEval.totalAffected,
      connecting: paxEval.connectingCount,
      missedConnectionRisk: paxEval.missedConnectionRiskCount,
      specialAssistance: paxEval.specialAssistanceCount
    },
    baggageSummary: {
      total: bagEval.totalAffected,
      atRisk: bagEval.atRiskCount,
      transfer: bagEval.transferCount
    },
    crew: assignedCrew,
    disruptions
  });
});
apiRouter.get("/passengers", (req, res) => {
  const db = getDb();
  const flightId = typeof req.query.flightId === "string" && req.query.flightId !== "ALL" ? req.query.flightId : null;
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const isViewer = req.authUser.role === "VIEWER";
  let list = [...db.passengers];
  if (flightId) list = list.filter((p) => p.flightId === flightId);
  if (search) {
    list = list.filter(
      (p) => p.name.toLowerCase().includes(search) || p.bookingReference.toLowerCase().includes(search) || p.seatNumber.toLowerCase().includes(search)
    );
  }
  const enriched = list.map((p) => {
    const flight = db.flights.find((f) => f.id === p.flightId);
    const delayMin = flight?.delayMinutes ?? 0;
    const adjustedConn = p.connectionTimeMinutes !== null ? p.connectionTimeMinutes - delayMin : null;
    const connectionAtRisk = Boolean(p.connectionFlightId) && (flight?.status === "CANCELLED" || flight?.status === "DIVERTED" || adjustedConn !== null && adjustedConn < db.settings.connectionRiskThresholdMinutes);
    return {
      ...p,
      // Mask PII for least-privilege Viewer role
      contactEmail: isViewer ? maskEmail(p.contactEmail) : p.contactEmail,
      contactPhone: isViewer ? maskPhone(p.contactPhone) : p.contactPhone,
      flightNumber: flight?.flightNumber ?? "Unknown",
      flightStatus: flight?.status ?? "UNKNOWN",
      flightDelayMinutes: delayMin,
      adjustedConnectionMinutes: adjustedConn,
      connectionAtRisk
    };
  });
  res.json({ passengers: enriched, piiMasked: isViewer });
});
apiRouter.get("/gates", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  const gates = airportId ? db.gates.filter((g) => g.airportId === airportId) : db.gates;
  const conflicts = detectGateConflicts(db.flights, gates);
  const enriched = gates.map((g) => {
    const flight = g.currentFlightId ? db.flights.find((f) => f.id === g.currentFlightId) : null;
    const airport = db.airports.find((a) => a.id === g.airportId);
    return {
      ...g,
      airportCode: airport?.code ?? "N/A",
      currentFlightNumber: flight?.flightNumber ?? null,
      currentFlightStatus: flight?.status ?? null,
      currentAircraftType: flight?.aircraftType ?? null
    };
  });
  res.json({ gates: enriched, conflicts });
});
apiRouter.get("/baggage", (req, res) => {
  const db = getDb();
  const flightId = typeof req.query.flightId === "string" && req.query.flightId !== "ALL" ? req.query.flightId : null;
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  let list = [...db.baggage];
  if (flightId) list = list.filter((b) => b.flightId === flightId);
  const enriched = list.map((b) => {
    const flt = db.flights.find((f) => f.id === b.flightId);
    const pax = db.passengers.find((p) => p.id === b.passengerId);
    return {
      ...b,
      flightNumber: flt?.flightNumber ?? "Unknown",
      passengerName: pax?.name ?? "Unknown"
    };
  });
  res.json({ baggage: enriched });
});
apiRouter.get("/crew", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  const list = airportId ? db.crew.filter((c) => c.baseAirportId === airportId) : db.crew;
  const warnings = evaluateCrewConstraints(list, db.flights, db.settings.crewSimulationLimits);
  const enriched = list.map((c) => {
    const flt = c.assignedFlightId ? db.flights.find((f) => f.id === c.assignedFlightId) : null;
    const airport = db.airports.find((a) => a.id === c.baseAirportId);
    return {
      ...c,
      baseAirportCode: airport?.code ?? "N/A",
      assignedFlightNumber: flt?.flightNumber ?? null
    };
  });
  res.json({
    crew: enriched,
    warnings,
    simulationAssumptions: db.settings.crewSimulationLimits
  });
});
apiRouter.get("/disruptions", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  const list = airportId ? db.disruptions.filter((d) => d.airportId === airportId) : db.disruptions;
  res.json({ disruptions: list });
});
apiRouter.post(
  "/disruptions/simulate",
  requireRole("ADMIN", "OPERATOR"),
  (req, res) => {
    const parsed = SimulateDisruptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid simulation request." });
      return;
    }
    const db = getDb();
    const flight = db.flights.find((f) => f.id === parsed.data.flightId);
    if (!flight) {
      res.status(404).json({ error: "Selected flight not found." });
      return;
    }
    const airport = db.airports.find((a) => a.id === flight.airportId);
    const disruption = applyWhatIfSimulation({
      flight,
      scenario: parsed.data.scenario,
      airportCode: airport?.code ?? "N/A",
      gates: db.gates,
      crew: db.crew,
      passengers: db.passengers,
      baggage: db.baggage,
      settings: db.settings,
      notes: parsed.data.notes
    });
    syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
    db.disruptions.unshift(disruption);
    saveDb();
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "DISRUPTION_SIMULATED",
      category: "SIMULATION",
      resourceType: "DISRUPTION",
      resourceId: disruption.id,
      details: `Simulated ${parsed.data.scenario} on ${flight.flightNumber} (${airport?.code ?? ""}).`,
      outcome: "SUCCESS"
    });
    res.status(201).json({ disruption, flight });
  }
);
apiRouter.post(
  "/disruptions/:id/reset",
  requireRole("ADMIN", "OPERATOR"),
  (req, res) => {
    const db = getDb();
    const target = db.disruptions.find((d) => d.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "Disruption not found." });
      return;
    }
    const result = resetSimulationsToBaseline();
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "SIMULATION_RESET",
      category: "SIMULATION",
      resourceType: "SYSTEM",
      resourceId: req.params.id,
      details: `Reset digital twin back to baseline (${result.clearedSimulations} simulated disruption(s) cleared).`,
      outcome: "SUCCESS"
    });
    res.json({ ok: true, ...result });
  }
);
apiRouter.post(
  "/disruptions/reset-all",
  requireRole("ADMIN", "OPERATOR"),
  (req, res) => {
    const result = resetSimulationsToBaseline();
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "SIMULATION_RESET_ALL",
      category: "SIMULATION",
      resourceType: "SYSTEM",
      resourceId: "BASELINE",
      details: `Restored all flights/gates/crew/baggage to baseline (${result.clearedSimulations} simulations cleared).`,
      outcome: "SUCCESS"
    });
    res.json({ ok: true, ...result });
  }
);
apiRouter.get("/weather/:airportId", async (req, res) => {
  const db = getDb();
  const airport = db.airports.find(
    (a) => a.id === req.params.airportId || a.code === req.params.airportId.toUpperCase()
  );
  if (!airport) {
    res.status(404).json({ error: "Airport not found." });
    return;
  }
  const weather = await getAirportWeather(airport);
  res.json({ weather });
});
apiRouter.get("/telemetry/:airportId", async (req, res) => {
  const db = getDb();
  const airport = db.airports.find(
    (a) => a.id === req.params.airportId || a.code === req.params.airportId.toUpperCase()
  );
  if (!airport) {
    res.status(404).json({ error: "Airport not found." });
    return;
  }
  const telemetry = await getAirportTelemetry(airport);
  res.json({ telemetry });
});
apiRouter.get("/agents/runs", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  const runs = airportId ? db.agentRuns.filter((r) => r.airportId === airportId) : db.agentRuns;
  res.json({ runs });
});
apiRouter.post(
  "/agents/execute/:disruptionId",
  requireRole("ADMIN", "OPERATOR"),
  async (req, res) => {
    try {
      const run = await startSixAgentWorkflow(req.params.disruptionId, req.authUser.email);
      res.status(202).json({ run });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : "Unable to start agent workflow." });
    }
  }
);
apiRouter.get("/agents/status/:executionId", (req, res) => {
  const db = getDb();
  const run = db.agentRuns.find((r) => r.executionId === req.params.executionId);
  if (!run) {
    res.status(404).json({ error: "Agent execution run not found." });
    return;
  }
  res.json({ run });
});
apiRouter.get("/agents/logs/:executionId", (req, res) => {
  const db = getDb();
  const run = db.agentRuns.find((r) => r.executionId === req.params.executionId);
  if (!run) {
    res.status(404).json({ error: "Agent execution run not found." });
    return;
  }
  res.json({ executionId: run.executionId, status: run.status, logs: run.logs });
});
apiRouter.post("/agents/test-gemini", requireRole("ADMIN", "OPERATOR"), async (_req, res) => {
  const db = getDb();
  const result = await testGeminiConnection(db.settings.geminiModelPrimary);
  res.json(result);
});
apiRouter.get("/recovery", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  const plans = airportId ? db.recoveryPlans.filter((p) => p.airport_id === airportId) : db.recoveryPlans;
  res.json({ plans });
});
apiRouter.get("/recovery/flight/:flightId", (req, res) => {
  const db = getDb();
  const plans = db.recoveryPlans.filter((p) => p.flight_id === req.params.flightId);
  res.json({ plans });
});
apiRouter.get("/recovery/:recoveryId", (req, res) => {
  const db = getDb();
  const plan = db.recoveryPlans.find((p) => p.recovery_id === req.params.recoveryId);
  if (!plan) {
    res.status(404).json({ error: "Recovery plan not found." });
    return;
  }
  res.json({ plan });
});
apiRouter.post(
  "/recovery/:recoveryId/approve",
  requireRole("ADMIN", "OPERATOR"),
  (req, res) => {
    const parsed = RecoveryDecisionSchema.safeParse(req.body ?? {});
    const db = getDb();
    const plan = db.recoveryPlans.find((p) => p.recovery_id === req.params.recoveryId);
    if (!plan) {
      res.status(404).json({ error: "Recovery plan not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    plan.approval_status = "APPROVED";
    plan.approved_by = req.authUser.email;
    plan.approved_at = now;
    plan.approval_notes = parsed.success ? parsed.data.notes ?? null : null;
    plan.updated_at = now;
    for (const act of plan.recommended_actions) {
      act.status = "APPROVED";
    }
    const disruption = db.disruptions.find((d) => d.id === plan.disruption_id);
    if (disruption) {
      disruption.status = "RESOLVED";
      disruption.updatedAt = now;
    }
    saveDb();
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "RECOVERY_PLAN_APPROVED",
      category: "RECOVERY",
      resourceType: "RECOVERY_PLAN",
      resourceId: plan.recovery_id,
      details: `Approved recovery plan ${plan.recovery_id} for ${plan.flight_number}.${plan.approval_notes ? ` Notes: ${plan.approval_notes}` : ""}`,
      outcome: "SUCCESS"
    });
    res.json({ plan });
  }
);
apiRouter.post(
  "/recovery/:recoveryId/reject",
  requireRole("ADMIN", "OPERATOR"),
  (req, res) => {
    const parsed = RecoveryDecisionSchema.safeParse(req.body ?? {});
    const db = getDb();
    const plan = db.recoveryPlans.find((p) => p.recovery_id === req.params.recoveryId);
    if (!plan) {
      res.status(404).json({ error: "Recovery plan not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    plan.approval_status = "REJECTED";
    plan.approved_by = req.authUser.email;
    plan.approved_at = now;
    plan.approval_notes = parsed.success ? parsed.data.notes ?? null : null;
    plan.updated_at = now;
    for (const act of plan.recommended_actions) {
      act.status = "REJECTED";
    }
    saveDb();
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "RECOVERY_PLAN_REJECTED",
      category: "RECOVERY",
      resourceType: "RECOVERY_PLAN",
      resourceId: plan.recovery_id,
      details: `Rejected recovery plan ${plan.recovery_id} for ${plan.flight_number}.${plan.approval_notes ? ` Notes: ${plan.approval_notes}` : ""}`,
      outcome: "WARNING"
    });
    res.json({ plan });
  }
);
apiRouter.get("/notifications", (_req, res) => {
  const db = getDb();
  res.json({
    twilioConfigured: isTwilioConfigured(),
    notifications: db.notifications
  });
});
apiRouter.post(
  "/notifications/send",
  requireRole("ADMIN", "OPERATOR"),
  async (req, res) => {
    const parsed = NotificationSendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid notification request." });
      return;
    }
    const db = getDb();
    const pax = parsed.data.passengerId ? db.passengers.find((p) => p.id === parsed.data.passengerId) : void 0;
    const flt = parsed.data.flightId ? db.flights.find((f) => f.id === parsed.data.flightId) : pax ? db.flights.find((f) => f.id === pax.flightId) : void 0;
    let checkInUrl = null;
    if (parsed.data.includeCheckInLink && pax) {
      if (!pax.checkInToken) {
        pax.checkInToken = `CHK-${crypto3.randomBytes(6).toString("hex").toUpperCase()}`;
        saveDb();
      }
      const baseUrl = (process.env.APP_URL || "").replace(/\/$/, "");
      checkInUrl = baseUrl ? `${baseUrl}/?checkin=${encodeURIComponent(pax.checkInToken)}` : `/?checkin=${encodeURIComponent(pax.checkInToken)}`;
    }
    const fullMessage = checkInUrl ? `${parsed.data.messageBody}
Demo Check-In: ${checkInUrl}` : parsed.data.messageBody;
    const recipientPhone = pax?.contactPhone || "";
    const outcome = recipientPhone ? await sendWhatsAppMessage(recipientPhone, fullMessage) : {
      configured: isTwilioConfigured(),
      deliveryStatus: "NOT_CONFIGURED",
      providerMessageSid: null,
      providerNote: "No passenger phone selected; saved as internal operational advisory."
    };
    const record = {
      id: generateId("NTF"),
      passengerId: pax?.id ?? null,
      bookingReference: pax?.bookingReference ?? null,
      flightId: flt?.id ?? null,
      flightNumber: flt?.flightNumber ?? null,
      recipientMasked: recipientPhone ? maskPhone(recipientPhone) : "Operational Log",
      channel: "WHATSAPP",
      templateName: parsed.data.templateName,
      messageBody: fullMessage,
      checkInUrl,
      provider: outcome.configured ? "TWILIO_WHATSAPP" : "INTERNAL_LOG",
      deliveryStatus: outcome.deliveryStatus,
      providerMessageSid: outcome.providerMessageSid,
      providerNote: outcome.providerNote,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      createdBy: req.authUser.email
    };
    db.notifications.unshift(record);
    saveDb();
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "NOTIFICATION_DISPATCHED",
      category: "NOTIFICATION",
      resourceType: "NOTIFICATION",
      resourceId: record.id,
      details: `Template ${record.templateName} status: ${record.deliveryStatus}.`,
      outcome: outcome.deliveryStatus === "FAILED" ? "FAILURE" : "SUCCESS"
    });
    res.status(201).json({ notification: record });
  }
);
apiRouter.post(
  "/checkin/generate/:passengerId",
  requireRole("ADMIN", "OPERATOR"),
  async (req, res) => {
    const db = getDb();
    const pax = db.passengers.find((p) => p.id === req.params.passengerId);
    if (!pax) {
      res.status(404).json({ error: "Passenger not found." });
      return;
    }
    if (!pax.checkInToken) {
      pax.checkInToken = `CHK-${crypto3.randomBytes(6).toString("hex").toUpperCase()}`;
      pax.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      saveDb();
    }
    const flight = db.flights.find((f) => f.id === pax.flightId);
    const baseUrl = (process.env.APP_URL || "").replace(/\/$/, "");
    const checkInLink = baseUrl ? `${baseUrl}/api/checkin/verify/${encodeURIComponent(pax.checkInToken)}` : `/api/checkin/verify/${encodeURIComponent(pax.checkInToken)}`;
    const qrDataUrl = await QRCode.toDataURL(
      JSON.stringify({
        demoOnly: true,
        bookingReference: pax.bookingReference,
        flightNumber: flight?.flightNumber ?? "N/A",
        token: pax.checkInToken
      }),
      { width: 240, margin: 1, color: { dark: "#080D18", light: "#FFFFFF" } }
    );
    addAuditLog({
      actorId: req.authUser.userId,
      actorEmail: req.authUser.email,
      actorRole: req.authUser.role,
      action: "QR_CHECKIN_GENERATED",
      category: "CHECKIN",
      resourceType: "PASSENGER",
      resourceId: pax.id,
      details: `Generated demo QR check-in code for ${pax.bookingReference}.`,
      outcome: "SUCCESS"
    });
    res.json({
      demoOnly: true,
      bookingReference: pax.bookingReference,
      token: pax.checkInToken,
      verifyUrl: checkInLink,
      qrDataUrl,
      boardingStatus: pax.boardingStatus,
      flightNumber: flight?.flightNumber ?? "N/A"
    });
  }
);
apiRouter.get("/reports/analytics", (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === "string" && req.query.airportId !== "ALL" ? req.query.airportId : null;
  const flights = airportId ? db.flights.filter((f) => f.airportId === airportId) : db.flights;
  const disruptions = airportId ? db.disruptions.filter((d) => d.airportId === airportId) : db.disruptions;
  const gates = airportId ? db.gates.filter((g) => g.airportId === airportId) : db.gates;
  const runs = airportId ? db.agentRuns.filter((r) => r.airportId === airportId) : db.agentRuns;
  const plans = airportId ? db.recoveryPlans.filter((p) => p.airport_id === airportId) : db.recoveryPlans;
  const disruptionByType = {};
  for (const d of disruptions) {
    disruptionByType[d.disruptionType] = (disruptionByType[d.disruptionType] || 0) + 1;
  }
  const airportPerformance = db.airports.map((a) => {
    const af = db.flights.filter((f) => f.airportId === a.id);
    const delayed = af.filter((f) => f.status === "DELAYED").length;
    const avgDelay = af.length > 0 ? Math.round(af.reduce((acc, f) => acc + f.delayMinutes, 0) / af.length) : 0;
    return {
      code: a.code,
      totalFlights: af.length,
      delayedFlights: delayed,
      onTimeFlights: Math.max(0, af.length - delayed - af.filter((f) => f.status === "CANCELLED").length),
      avgDelayMinutes: avgDelay
    };
  });
  const agentTimings = {};
  for (const run of runs) {
    for (const log of run.logs) {
      if (typeof log.durationMs === "number") {
        agentTimings[log.agentName] = agentTimings[log.agentName] || { sumMs: 0, count: 0 };
        agentTimings[log.agentName].sumMs += log.durationMs;
        agentTimings[log.agentName].count += 1;
      }
    }
  }
  res.json({
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    airportPerformance,
    disruptionByType,
    gateUtilization: {
      occupied: gates.filter((g) => g.availabilityStatus === "OCCUPIED").length,
      available: gates.filter((g) => g.availabilityStatus === "AVAILABLE").length,
      maintenance: gates.filter((g) => g.availabilityStatus === "MAINTENANCE").length,
      unavailable: gates.filter((g) => g.availabilityStatus === "UNAVAILABLE").length
    },
    recoveryOutcomes: {
      pending: plans.filter((p) => p.approval_status === "PENDING_APPROVAL").length,
      approved: plans.filter((p) => p.approval_status === "APPROVED").length,
      rejected: plans.filter((p) => p.approval_status === "REJECTED").length,
      incomplete: plans.filter((p) => p.approval_status === "INCOMPLETE").length
    },
    agentAvgDurationMs: Object.entries(agentTimings).map(([agent, stats]) => ({
      agent,
      avgMs: Math.round(stats.sumMs / stats.count),
      runs: stats.count
    })),
    delayDistribution: flights.map((f) => ({
      flightNumber: f.flightNumber,
      airportId: f.airportId,
      delayMinutes: f.delayMinutes,
      status: f.status
    })),
    totalAgentRuns: runs.length
  });
});
apiRouter.get("/audit-logs", (req, res) => {
  const db = getDb();
  const category = typeof req.query.category === "string" && req.query.category !== "ALL" ? req.query.category : null;
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  let logs = [...db.auditLogs];
  if (category) logs = logs.filter((l) => l.category === category);
  if (search) {
    logs = logs.filter(
      (l) => l.action.toLowerCase().includes(search) || l.details.toLowerCase().includes(search) || l.actorEmail.toLowerCase().includes(search)
    );
  }
  res.json({ logs: logs.slice(0, 200) });
});
apiRouter.get("/settings", (_req, res) => {
  const db = getDb();
  res.json({
    settings: db.settings,
    integrations: {
      geminiConfigured: isGeminiConfigured(),
      twilioConfigured: isTwilioConfigured(),
      openSkyAuthConfigured: Boolean(process.env.OPENSKY_USERNAME && process.env.OPENSKY_PASSWORD),
      openMeteoStatus: "PUBLIC_ENDPOINT"
    }
  });
});
apiRouter.put("/settings", requireRole("ADMIN"), (req, res) => {
  const parsed = UpdateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid settings payload." });
    return;
  }
  const db = getDb();
  db.settings = {
    ...db.settings,
    ...parsed.data,
    delayThresholds: parsed.data.delayThresholds ?? db.settings.delayThresholds,
    crewSimulationLimits: parsed.data.crewSimulationLimits ?? db.settings.crewSimulationLimits
  };
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  saveDb();
  addAuditLog({
    actorId: req.authUser.userId,
    actorEmail: req.authUser.email,
    actorRole: req.authUser.role,
    action: "SETTINGS_UPDATED",
    category: "SETTINGS",
    resourceType: "SYSTEM",
    resourceId: "SETTINGS",
    details: "Updated AeroNexus operational thresholds and refresh configuration.",
    outcome: "SUCCESS"
  });
  res.json({ settings: db.settings });
});

// server/app.ts
function createApiApp() {
  getDb();
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app2.use(express.json({ limit: "1mb" }));
  app2.use(
    "/api",
    (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
    apiRouter
  );
  app2.use(
    "/api",
    (err, _req, res, _next) => {
      console.error("[AeroNexus API Error]", err.message);
      res.status(500).json({ error: "An unexpected server error occurred." });
    }
  );
  return app2;
}

// server/vercelHandler.ts
dotenv.config();
var app = createApiApp();
function handler(req, res) {
  const url = req.url || "/";
  if (!url.startsWith("/api")) {
    req.url = url === "/" ? "/api" : `/api${url.startsWith("/") ? "" : "/"}${url}`;
  }
  return app(req, res);
}
export {
  handler as default
};
