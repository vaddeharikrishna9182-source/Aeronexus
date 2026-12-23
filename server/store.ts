import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import type {
  AirportRecord,
  AuditLogRecord,
  BaggageRecord,
  CrewRecord,
  DatabaseSchema,
  DisruptionRecord,
  FlightRecord,
  GateRecord,
  PassengerRecord,
  SystemSettings,
} from './types.ts';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'aeronexus_data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'aeronexus_db.json');
let persistenceDisabled = false;

const DEFAULT_SETTINGS: SystemSettings = {
  delayThresholds: {
    lowMin: 15,
    mediumMin: 30,
    highMin: 60,
    criticalMin: 120,
  },
  crewSimulationLimits: {
    maxDutyHours: 12,
    minRestHours: 10,
  },
  connectionRiskThresholdMinutes: 45,
  autoRefreshSeconds: 60,
  geminiModelPrimary: 'gemini-helium',
  geminiModelSecondary: 'gemini-3.5-flash-lite',
};

function isoOffset(minutesFromNow: number): string {
  return new Date(Date.now() + minutesFromNow * 60_000).toISOString();
}

function buildSeedAirports(now: string): AirportRecord[] {
  const entries: Array<{
    code: string;
    icao: string;
    name: string;
    city: string;
    state: string;
    country: string;
    lat: number;
    lng: number;
    elev: number;
    tz: string;
    terminals: string[];
    runways: number;
    status?: AirportRecord['operationalStatus'];
  }> = [
    // Primary operational hubs
    { code: 'HYD', icao: 'VOHS', name: 'Rajiv Gandhi International Airport', city: 'Hyderabad', state: 'Telangana', country: 'India', lat: 17.2403, lng: 78.4294, elev: 2024, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 2 },
    { code: 'BOM', icao: 'VABB', name: 'Chhatrapati Shivaji Maharaj International Airport', city: 'Mumbai', state: 'Maharashtra', country: 'India', lat: 19.0896, lng: 72.8656, elev: 37, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 2, status: 'CONSTRAINED' },
    { code: 'VTZ', icao: 'VOVZ', name: 'Visakhapatnam International Airport', city: 'Visakhapatnam', state: 'Andhra Pradesh', country: 'India', lat: 17.7212, lng: 83.2245, elev: 15, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 2 },
    // Major Indian metros & tier-1 hubs
    { code: 'DEL', icao: 'VIDP', name: 'Indira Gandhi International Airport', city: 'New Delhi', state: 'Delhi', country: 'India', lat: 28.5562, lng: 77.1000, elev: 777, tz: 'Asia/Kolkata', terminals: ['T1', 'T2', 'T3'], runways: 4 },
    { code: 'BLR', icao: 'VOBL', name: 'Kempegowda International Airport', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 13.1986, lng: 77.7066, elev: 3000, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 2 },
    { code: 'MAA', icao: 'VOMM', name: 'Chennai International Airport', city: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 12.9941, lng: 80.1709, elev: 52, tz: 'Asia/Kolkata', terminals: ['T1', 'T2', 'T4'], runways: 2 },
    { code: 'CCU', icao: 'VECC', name: 'Netaji Subhas Chandra Bose International Airport', city: 'Kolkata', state: 'West Bengal', country: 'India', lat: 22.6547, lng: 88.4467, elev: 16, tz: 'Asia/Kolkata', terminals: ['T2'], runways: 2 },
    { code: 'COK', icao: 'VOCI', name: 'Cochin International Airport', city: 'Kochi', state: 'Kerala', country: 'India', lat: 10.1520, lng: 76.4019, elev: 30, tz: 'Asia/Kolkata', terminals: ['T1', 'T2', 'T3'], runways: 1 },
    { code: 'AMD', icao: 'VAAH', name: 'Sardar Vallabhbhai Patel International Airport', city: 'Ahmedabad', state: 'Gujarat', country: 'India', lat: 23.0772, lng: 72.6347, elev: 189, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    { code: 'PNQ', icao: 'VAPO', name: 'Pune International Airport', city: 'Pune', state: 'Maharashtra', country: 'India', lat: 18.5822, lng: 73.9197, elev: 1942, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    // Major regional & international Indian airports
    { code: 'GOI', icao: 'VOGO', name: 'Dabolim Airport', city: 'Vasco da Gama', state: 'Goa', country: 'India', lat: 15.3808, lng: 73.8314, elev: 150, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'GOX', icao: 'VOGA', name: 'Manohar International Airport', city: 'Mopa', state: 'Goa', country: 'India', lat: 15.7367, lng: 73.8689, elev: 558, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'JAI', icao: 'VIJP', name: 'Jaipur International Airport', city: 'Jaipur', state: 'Rajasthan', country: 'India', lat: 26.8242, lng: 75.8122, elev: 1263, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    { code: 'LKO', icao: 'VILK', name: 'Chaudhary Charan Singh International Airport', city: 'Lucknow', state: 'Uttar Pradesh', country: 'India', lat: 26.7606, lng: 80.8893, elev: 410, tz: 'Asia/Kolkata', terminals: ['T1', 'T2', 'T3'], runways: 1 },
    { code: 'GAU', icao: 'VEGT', name: 'Lokpriya Gopinath Bordoloi International Airport', city: 'Guwahati', state: 'Assam', country: 'India', lat: 26.1061, lng: 91.5859, elev: 162, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'TRV', icao: 'VOTV', name: 'Thiruvananthapuram International Airport', city: 'Thiruvananthapuram', state: 'Kerala', country: 'India', lat: 8.4821, lng: 76.9200, elev: 15, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    { code: 'IXC', icao: 'VICG', name: 'Shaheed Bhagat Singh International Airport', city: 'Chandigarh', state: 'Chandigarh', country: 'India', lat: 30.6735, lng: 76.7885, elev: 1012, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'NAG', icao: 'VANP', name: 'Dr. Babasaheb Ambedkar International Airport', city: 'Nagpur', state: 'Maharashtra', country: 'India', lat: 21.0922, lng: 79.0472, elev: 1033, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IDR', icao: 'VAID', name: 'Devi Ahilya Bai Holkar Airport', city: 'Indore', state: 'Madhya Pradesh', country: 'India', lat: 22.7218, lng: 75.8011, elev: 1850, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'BBI', icao: 'VEBS', name: 'Biju Patnaik International Airport', city: 'Bhubaneswar', state: 'Odisha', country: 'India', lat: 20.2444, lng: 85.8178, elev: 138, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    { code: 'SXR', icao: 'VISR', name: 'Sheikh ul-Alam International Airport', city: 'Srinagar', state: 'Jammu & Kashmir', country: 'India', lat: 33.9871, lng: 74.7742, elev: 5429, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'PAT', icao: 'VEPT', name: 'Jay Prakash Narayan International Airport', city: 'Patna', state: 'Bihar', country: 'India', lat: 25.5913, lng: 85.0880, elev: 170, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'VNS', icao: 'VEBN', name: 'Lal Bahadur Shastri International Airport', city: 'Varanasi', state: 'Uttar Pradesh', country: 'India', lat: 25.4524, lng: 82.8593, elev: 266, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'CJB', icao: 'VOCB', name: 'Coimbatore International Airport', city: 'Coimbatore', state: 'Tamil Nadu', country: 'India', lat: 11.0300, lng: 77.0434, elev: 1324, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IXR', icao: 'VERC', name: 'Birsa Munda Airport', city: 'Ranchi', state: 'Jharkhand', country: 'India', lat: 23.3143, lng: 85.3217, elev: 2148, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'STV', icao: 'VASU', name: 'Surat International Airport', city: 'Surat', state: 'Gujarat', country: 'India', lat: 21.1141, lng: 72.7418, elev: 16, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'BDQ', icao: 'VABO', name: 'Vadodara Airport', city: 'Vadodara', state: 'Gujarat', country: 'India', lat: 22.3362, lng: 73.2263, elev: 129, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'RPR', icao: 'VERP', name: 'Swami Vivekananda Airport', city: 'Raipur', state: 'Chhattisgarh', country: 'India', lat: 21.1804, lng: 81.7388, elev: 1041, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IXB', icao: 'VEBD', name: 'Bagdogra International Airport', city: 'Siliguri', state: 'West Bengal', country: 'India', lat: 26.6812, lng: 88.3286, elev: 412, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IMF', icao: 'VEIM', name: 'Bir Tikendrajit International Airport', city: 'Imphal', state: 'Manipur', country: 'India', lat: 24.7600, lng: 93.8967, elev: 2542, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'ATQ', icao: 'VIAR', name: 'Sri Guru Ram Dass Jee International Airport', city: 'Amritsar', state: 'Punjab', country: 'India', lat: 31.7096, lng: 74.7973, elev: 756, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'CCJ', icao: 'VOCL', name: 'Calicut International Airport', city: 'Kozhikode', state: 'Kerala', country: 'India', lat: 11.1368, lng: 75.9553, elev: 342, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    { code: 'IXE', icao: 'VOML', name: 'Mangaluru International Airport', city: 'Mangaluru', state: 'Karnataka', country: 'India', lat: 12.9613, lng: 74.8901, elev: 337, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IXM', icao: 'VOMD', name: 'Madurai Airport', city: 'Madurai', state: 'Tamil Nadu', country: 'India', lat: 9.8345, lng: 78.0934, elev: 459, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'TRZ', icao: 'VOTR', name: 'Tiruchirappalli International Airport', city: 'Tiruchirappalli', state: 'Tamil Nadu', country: 'India', lat: 10.7654, lng: 78.7097, elev: 288, tz: 'Asia/Kolkata', terminals: ['T1', 'T2'], runways: 1 },
    { code: 'VGA', icao: 'VOBZ', name: 'Vijayawada International Airport', city: 'Vijayawada', state: 'Andhra Pradesh', country: 'India', lat: 16.5304, lng: 80.7968, elev: 82, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'UDR', icao: 'VAUD', name: 'Maharana Pratap Airport', city: 'Udaipur', state: 'Rajasthan', country: 'India', lat: 24.6177, lng: 73.8961, elev: 1684, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'BHO', icao: 'VABP', name: 'Raja Bhoj Airport', city: 'Bhopal', state: 'Madhya Pradesh', country: 'India', lat: 23.2875, lng: 77.3374, elev: 1719, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'DED', icao: 'VIDN', name: 'Jolly Grant Airport', city: 'Dehradun', state: 'Uttarakhand', country: 'India', lat: 30.1897, lng: 78.1803, elev: 1831, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IXJ', icao: 'VIJU', name: 'Jammu Airport', city: 'Jammu', state: 'Jammu & Kashmir', country: 'India', lat: 32.6891, lng: 74.8374, elev: 1029, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'IXZ', icao: 'VOPB', name: 'Veer Savarkar International Airport', city: 'Port Blair', state: 'Andaman & Nicobar Islands', country: 'India', lat: 11.6412, lng: 92.7297, elev: 14, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    { code: 'TIR', icao: 'VOTP', name: 'Tirupati Airport', city: 'Tirupati', state: 'Andhra Pradesh', country: 'India', lat: 13.6325, lng: 79.5433, elev: 350, tz: 'Asia/Kolkata', terminals: ['T1'], runways: 1 },
    // Connected international hub corridors
    { code: 'DXB', icao: 'OMDB', name: 'Dubai International Airport', city: 'Dubai', state: 'Dubai', country: 'UAE', lat: 25.2532, lng: 55.3657, elev: 62, tz: 'Asia/Dubai', terminals: ['T1', 'T2', 'T3'], runways: 2 },
    { code: 'SIN', icao: 'WSSS', name: 'Singapore Changi Airport', city: 'Singapore', state: 'Singapore', country: 'Singapore', lat: 1.3644, lng: 103.9915, elev: 22, tz: 'Asia/Singapore', terminals: ['T1', 'T2', 'T3', 'T4'], runways: 3 },
    { code: 'DOH', icao: 'OTHH', name: 'Hamad International Airport', city: 'Doha', state: 'Doha', country: 'Qatar', lat: 25.2731, lng: 51.6081, elev: 13, tz: 'Asia/Qatar', terminals: ['T1'], runways: 2 },
    { code: 'LHR', icao: 'EGLL', name: 'London Heathrow Airport', city: 'London', state: 'Greater London', country: 'United Kingdom', lat: 51.4700, lng: -0.4543, elev: 83, tz: 'Europe/London', terminals: ['T2', 'T3', 'T4', 'T5'], runways: 2 },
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
    operationalStatus: e.status ?? 'OPERATIONAL',
    dataSource: 'REAL',
    createdAt: now,
    updatedAt: now,
  }));
}

function buildSeedData(): DatabaseSchema {
  const now = new Date().toISOString();

  // Public aeronautical airport reference coordinates and metadata
  const airports: AirportRecord[] = buildSeedAirports(now);

  // Synthetic gate configurations per airport
  const gates: GateRecord[] = [
    // HYD
    { id: 'G-HYD-01', airportId: 'APT-HYD', gateNumber: 'G01', terminal: 'T1', aircraftCompatibility: ['A320', 'A321', 'B737'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-HYD-101', scheduledStart: isoOffset(-30), scheduledEnd: isoOffset(45), estimatedReleaseTime: isoOffset(45), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-HYD-02', airportId: 'APT-HYD', gateNumber: 'G02', terminal: 'T1', aircraftCompatibility: ['A320', 'A321', 'B737', 'B787'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-HYD-102', scheduledStart: isoOffset(-10), scheduledEnd: isoOffset(85), estimatedReleaseTime: isoOffset(85), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-HYD-03', airportId: 'APT-HYD', gateNumber: 'G03', terminal: 'T1', aircraftCompatibility: ['A320', 'B737', 'ATR72'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-HYD-04', airportId: 'APT-HYD', gateNumber: 'G04', terminal: 'T1', aircraftCompatibility: ['A320', 'A321', 'B737', 'B787'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-HYD-05', airportId: 'APT-HYD', gateNumber: 'G05', terminal: 'T1', aircraftCompatibility: ['A320', 'A321'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-HYD-103', scheduledStart: isoOffset(10), scheduledEnd: isoOffset(110), estimatedReleaseTime: isoOffset(110), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-HYD-06', airportId: 'APT-HYD', gateNumber: 'G06', terminal: 'T1', aircraftCompatibility: ['A320', 'B737'], availabilityStatus: 'MAINTENANCE', currentFlightId: null, scheduledStart: isoOffset(-60), scheduledEnd: isoOffset(180), estimatedReleaseTime: isoOffset(180), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    // BOM
    { id: 'G-BOM-01', airportId: 'APT-BOM', gateNumber: '42', terminal: 'T2', aircraftCompatibility: ['A320', 'A321', 'B737', 'B787'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-BOM-201', scheduledStart: isoOffset(-20), scheduledEnd: isoOffset(120), estimatedReleaseTime: isoOffset(120), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-BOM-02', airportId: 'APT-BOM', gateNumber: '43', terminal: 'T2', aircraftCompatibility: ['A320', 'A321', 'B737', 'B787'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-BOM-202', scheduledStart: isoOffset(-15), scheduledEnd: isoOffset(75), estimatedReleaseTime: isoOffset(75), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-BOM-03', airportId: 'APT-BOM', gateNumber: '44', terminal: 'T2', aircraftCompatibility: ['A320', 'A321', 'B737'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-BOM-04', airportId: 'APT-BOM', gateNumber: '12', terminal: 'T1', aircraftCompatibility: ['A320', 'B737'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-BOM-203', scheduledStart: isoOffset(0), scheduledEnd: isoOffset(90), estimatedReleaseTime: isoOffset(90), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-BOM-05', airportId: 'APT-BOM', gateNumber: '14', terminal: 'T1', aircraftCompatibility: ['A320', 'A321', 'B737'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    // VTZ
    { id: 'G-VTZ-01', airportId: 'APT-VTZ', gateNumber: 'A1', terminal: 'T1', aircraftCompatibility: ['A320', 'A321', 'B737', 'ATR72'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-VTZ-301', scheduledStart: isoOffset(-15), scheduledEnd: isoOffset(60), estimatedReleaseTime: isoOffset(60), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-VTZ-02', airportId: 'APT-VTZ', gateNumber: 'A2', terminal: 'T1', aircraftCompatibility: ['A320', 'B737'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-VTZ-302', scheduledStart: isoOffset(20), scheduledEnd: isoOffset(95), estimatedReleaseTime: isoOffset(95), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-VTZ-03', airportId: 'APT-VTZ', gateNumber: 'A3', terminal: 'T1', aircraftCompatibility: ['A320', 'B737', 'ATR72'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-VTZ-04', airportId: 'APT-VTZ', gateNumber: 'A4', terminal: 'T1', aircraftCompatibility: ['A320', 'A321'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    // Additional major metro hubs (DEL, BLR, MAA, CCU, COK)
    { id: 'G-DEL-01', airportId: 'APT-DEL', gateNumber: 'D12', terminal: 'T3', aircraftCompatibility: ['A320', 'A321', 'B737', 'B787'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-DEL-401', scheduledStart: isoOffset(-20), scheduledEnd: isoOffset(90), estimatedReleaseTime: isoOffset(90), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-DEL-02', airportId: 'APT-DEL', gateNumber: 'D14', terminal: 'T3', aircraftCompatibility: ['A320', 'A321', 'B787'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-BLR-01', airportId: 'APT-BLR', gateNumber: 'B08', terminal: 'T2', aircraftCompatibility: ['A320', 'A321', 'B737'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-BLR-501', scheduledStart: isoOffset(-10), scheduledEnd: isoOffset(70), estimatedReleaseTime: isoOffset(70), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-BLR-02', airportId: 'APT-BLR', gateNumber: 'B10', terminal: 'T1', aircraftCompatibility: ['A320', 'B737', 'ATR72'], availabilityStatus: 'AVAILABLE', currentFlightId: null, scheduledStart: null, scheduledEnd: null, estimatedReleaseTime: null, hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-MAA-01', airportId: 'APT-MAA', gateNumber: 'M04', terminal: 'T2', aircraftCompatibility: ['A320', 'A321', 'B737'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-MAA-601', scheduledStart: isoOffset(-15), scheduledEnd: isoOffset(60), estimatedReleaseTime: isoOffset(60), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-CCU-01', airportId: 'APT-CCU', gateNumber: 'C18', terminal: 'T2', aircraftCompatibility: ['A320', 'A321', 'B737'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-CCU-701', scheduledStart: isoOffset(-5), scheduledEnd: isoOffset(80), estimatedReleaseTime: isoOffset(80), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'G-COK-01', airportId: 'APT-COK', gateNumber: 'K06', terminal: 'T3', aircraftCompatibility: ['A320', 'B737', 'B787'], availabilityStatus: 'OCCUPIED', currentFlightId: 'FLT-COK-801', scheduledStart: isoOffset(0), scheduledEnd: isoOffset(100), estimatedReleaseTime: isoOffset(100), hasConflict: false, conflictReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
  ];

  // Synthetic flight schedules clearly marked isSimulated: true
  const flights: FlightRecord[] = [
    // HYD
    {
      id: 'FLT-HYD-101', flightNumber: '6E 504', airline: 'IndiGo', aircraftType: 'A320', aircraftRegistration: 'VT-IVH',
      airportId: 'APT-HYD', direction: 'DEPARTURE', originCode: 'HYD', destinationCode: 'DEL',
      scheduledDeparture: isoOffset(25), estimatedDeparture: isoOffset(25), actualDeparture: null,
      scheduledArrival: isoOffset(155), estimatedArrival: isoOffset(155), actualArrival: null,
      status: 'BOARDING', delayMinutes: 0, gateId: 'G-HYD-01', gateNumber: 'G01', terminal: 'T1',
      downstreamFlightId: 'FLT-HYD-105', isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-HYD-102', flightNumber: 'AI 542', airline: 'Air India', aircraftType: 'B787', aircraftRegistration: 'VT-ANK',
      airportId: 'APT-HYD', direction: 'DEPARTURE', originCode: 'HYD', destinationCode: 'BOM',
      scheduledDeparture: isoOffset(40), estimatedDeparture: isoOffset(108), actualDeparture: null,
      scheduledArrival: isoOffset(125), estimatedArrival: isoOffset(193), actualArrival: null,
      status: 'DELAYED', delayMinutes: 68, gateId: 'G-HYD-02', gateNumber: 'G02', terminal: 'T1',
      downstreamFlightId: 'FLT-BOM-205', isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-HYD-103', flightNumber: 'UK 872', airline: 'Vistara', aircraftType: 'A321', aircraftRegistration: 'VT-TVB',
      airportId: 'APT-HYD', direction: 'ARRIVAL', originCode: 'BLR', destinationCode: 'HYD',
      scheduledDeparture: isoOffset(-35), estimatedDeparture: isoOffset(-35), actualDeparture: isoOffset(-32),
      scheduledArrival: isoOffset(45), estimatedArrival: isoOffset(45), actualArrival: null,
      status: 'IN_FLIGHT', delayMinutes: 0, gateId: 'G-HYD-05', gateNumber: 'G05', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-HYD-104', flightNumber: 'QP 1124', airline: 'Akasa Air', aircraftType: 'B737', aircraftRegistration: 'VT-YAA',
      airportId: 'APT-HYD', direction: 'DEPARTURE', originCode: 'HYD', destinationCode: 'VTZ',
      scheduledDeparture: isoOffset(135), estimatedDeparture: isoOffset(135), actualDeparture: null,
      scheduledArrival: isoOffset(205), estimatedArrival: isoOffset(205), actualArrival: null,
      status: 'SCHEDULED', delayMinutes: 0, gateId: 'G-HYD-03', gateNumber: 'G03', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-HYD-105', flightNumber: '6E 619', airline: 'IndiGo', aircraftType: 'A320', aircraftRegistration: 'VT-IVH',
      airportId: 'APT-HYD', direction: 'ARRIVAL', originCode: 'DEL', destinationCode: 'HYD',
      scheduledDeparture: isoOffset(195), estimatedDeparture: isoOffset(195), actualDeparture: null,
      scheduledArrival: isoOffset(325), estimatedArrival: isoOffset(325), actualArrival: null,
      status: 'SCHEDULED', delayMinutes: 0, gateId: 'G-HYD-04', gateNumber: 'G04', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-HYD-106', flightNumber: 'SG 418', airline: 'SpiceJet', aircraftType: 'B737', aircraftRegistration: 'VT-SZK',
      airportId: 'APT-HYD', direction: 'ARRIVAL', originCode: 'MAA', destinationCode: 'HYD',
      scheduledDeparture: isoOffset(-110), estimatedDeparture: isoOffset(-110), actualDeparture: isoOffset(-108),
      scheduledArrival: isoOffset(-25), estimatedArrival: isoOffset(-25), actualArrival: isoOffset(-22),
      status: 'LANDED', delayMinutes: 0, gateId: null, gateNumber: null, terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    // BOM
    {
      id: 'FLT-BOM-201', flightNumber: 'AI 102', airline: 'Air India', aircraftType: 'B787', aircraftRegistration: 'VT-ANL',
      airportId: 'APT-BOM', direction: 'DEPARTURE', originCode: 'BOM', destinationCode: 'LHR',
      scheduledDeparture: isoOffset(55), estimatedDeparture: isoOffset(102), actualDeparture: null,
      scheduledArrival: isoOffset(590), estimatedArrival: isoOffset(637), actualArrival: null,
      status: 'DELAYED', delayMinutes: 47, gateId: 'G-BOM-01', gateNumber: '42', terminal: 'T2',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-BOM-202', flightNumber: '6E 171', airline: 'IndiGo', aircraftType: 'A321', aircraftRegistration: 'VT-IUQ',
      airportId: 'APT-BOM', direction: 'DEPARTURE', originCode: 'BOM', destinationCode: 'HYD',
      scheduledDeparture: isoOffset(35), estimatedDeparture: isoOffset(35), actualDeparture: null,
      scheduledArrival: isoOffset(115), estimatedArrival: isoOffset(115), actualArrival: null,
      status: 'BOARDING', delayMinutes: 0, gateId: 'G-BOM-02', gateNumber: '43', terminal: 'T2',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-BOM-203', flightNumber: 'QP 1301', airline: 'Akasa Air', aircraftType: 'B737', aircraftRegistration: 'VT-YAC',
      airportId: 'APT-BOM', direction: 'DEPARTURE', originCode: 'BOM', destinationCode: 'VTZ',
      scheduledDeparture: isoOffset(65), estimatedDeparture: isoOffset(65), actualDeparture: null,
      scheduledArrival: isoOffset(180), estimatedArrival: isoOffset(180), actualArrival: null,
      status: 'SCHEDULED', delayMinutes: 0, gateId: 'G-BOM-04', gateNumber: '12', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-BOM-204', flightNumber: 'UK 996', airline: 'Vistara', aircraftType: 'A320', aircraftRegistration: 'VT-TNW',
      airportId: 'APT-BOM', direction: 'ARRIVAL', originCode: 'DEL', destinationCode: 'BOM',
      scheduledDeparture: isoOffset(-60), estimatedDeparture: isoOffset(-42), actualDeparture: isoOffset(-40),
      scheduledArrival: isoOffset(65), estimatedArrival: isoOffset(85), actualArrival: null,
      status: 'DELAYED', delayMinutes: 20, gateId: 'G-BOM-03', gateNumber: '44', terminal: 'T2',
      downstreamFlightId: 'FLT-BOM-205', isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-BOM-205', flightNumber: 'AI 645', airline: 'Air India', aircraftType: 'A320', aircraftRegistration: 'VT-EXM',
      airportId: 'APT-BOM', direction: 'DEPARTURE', originCode: 'BOM', destinationCode: 'DXB',
      scheduledDeparture: isoOffset(165), estimatedDeparture: isoOffset(165), actualDeparture: null,
      scheduledArrival: isoOffset(345), estimatedArrival: isoOffset(345), actualArrival: null,
      status: 'SCHEDULED', delayMinutes: 0, gateId: 'G-BOM-05', gateNumber: '14', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    // VTZ
    {
      id: 'FLT-VTZ-301', flightNumber: '6E 742', airline: 'IndiGo', aircraftType: 'A320', aircraftRegistration: 'VT-ITR',
      airportId: 'APT-VTZ', direction: 'DEPARTURE', originCode: 'VTZ', destinationCode: 'HYD',
      scheduledDeparture: isoOffset(30), estimatedDeparture: isoOffset(66), actualDeparture: null,
      scheduledArrival: isoOffset(105), estimatedArrival: isoOffset(141), actualArrival: null,
      status: 'DELAYED', delayMinutes: 36, gateId: 'G-VTZ-01', gateNumber: 'A1', terminal: 'T1',
      downstreamFlightId: 'FLT-HYD-104', isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-VTZ-302', flightNumber: 'AI 452', airline: 'Air India', aircraftType: 'A321', aircraftRegistration: 'VT-PPL',
      airportId: 'APT-VTZ', direction: 'ARRIVAL', originCode: 'DEL', destinationCode: 'VTZ',
      scheduledDeparture: isoOffset(-45), estimatedDeparture: isoOffset(-45), actualDeparture: isoOffset(-43),
      scheduledArrival: isoOffset(80), estimatedArrival: isoOffset(80), actualArrival: null,
      status: 'IN_FLIGHT', delayMinutes: 0, gateId: 'G-VTZ-02', gateNumber: 'A2', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-VTZ-303', flightNumber: '6E 409', airline: 'IndiGo', aircraftType: 'ATR72', aircraftRegistration: 'VT-IYG',
      airportId: 'APT-VTZ', direction: 'DEPARTURE', originCode: 'VTZ', destinationCode: 'MAA',
      scheduledDeparture: isoOffset(120), estimatedDeparture: isoOffset(120), actualDeparture: null,
      scheduledArrival: isoOffset(210), estimatedArrival: isoOffset(210), actualArrival: null,
      status: 'SCHEDULED', delayMinutes: 0, gateId: 'G-VTZ-03', gateNumber: 'A3', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-VTZ-304', flightNumber: 'IX 2741', airline: 'Air India Express', aircraftType: 'B737', aircraftRegistration: 'VT-BXJ',
      airportId: 'APT-VTZ', direction: 'DEPARTURE', originCode: 'VTZ', destinationCode: 'BLR',
      scheduledDeparture: isoOffset(160), estimatedDeparture: isoOffset(160), actualDeparture: null,
      scheduledArrival: isoOffset(250), estimatedArrival: isoOffset(250), actualArrival: null,
      status: 'SCHEDULED', delayMinutes: 0, gateId: 'G-VTZ-04', gateNumber: 'A4', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    // Expanded national & international trunk corridors (synthetic demonstration flights)
    {
      id: 'FLT-DEL-401', flightNumber: 'AI 401', airline: 'Air India', aircraftType: 'A321', aircraftRegistration: 'VT-PPA',
      airportId: 'APT-DEL', direction: 'DEPARTURE', originCode: 'DEL', destinationCode: 'CCU',
      scheduledDeparture: isoOffset(-15), estimatedDeparture: isoOffset(-15), actualDeparture: isoOffset(-12),
      scheduledArrival: isoOffset(115), estimatedArrival: isoOffset(115), actualArrival: null,
      status: 'IN_FLIGHT', delayMinutes: 0, gateId: 'G-DEL-01', gateNumber: 'D12', terminal: 'T3',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-DEL-402', flightNumber: '6E 2134', airline: 'IndiGo', aircraftType: 'A320', aircraftRegistration: 'VT-IVM',
      airportId: 'APT-DEL', direction: 'DEPARTURE', originCode: 'DEL', destinationCode: 'SXR',
      scheduledDeparture: isoOffset(30), estimatedDeparture: isoOffset(52), actualDeparture: null,
      scheduledArrival: isoOffset(115), estimatedArrival: isoOffset(137), actualArrival: null,
      status: 'DELAYED', delayMinutes: 22, gateId: 'G-DEL-02', gateNumber: 'D14', terminal: 'T3',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-BLR-501', flightNumber: 'QP 1352', airline: 'Akasa Air', aircraftType: 'B737', aircraftRegistration: 'VT-YAF',
      airportId: 'APT-BLR', direction: 'DEPARTURE', originCode: 'BLR', destinationCode: 'COK',
      scheduledDeparture: isoOffset(-20), estimatedDeparture: isoOffset(-20), actualDeparture: isoOffset(-18),
      scheduledArrival: isoOffset(50), estimatedArrival: isoOffset(50), actualArrival: null,
      status: 'IN_FLIGHT', delayMinutes: 0, gateId: 'G-BLR-01', gateNumber: 'B08', terminal: 'T2',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-BLR-502', flightNumber: '6E 6012', airline: 'IndiGo', aircraftType: 'A320', aircraftRegistration: 'VT-ITN',
      airportId: 'APT-BLR', direction: 'DEPARTURE', originCode: 'BLR', destinationCode: 'AMD',
      scheduledDeparture: isoOffset(45), estimatedDeparture: isoOffset(45), actualDeparture: null,
      scheduledArrival: isoOffset(180), estimatedArrival: isoOffset(180), actualArrival: null,
      status: 'BOARDING', delayMinutes: 0, gateId: 'G-BLR-02', gateNumber: 'B10', terminal: 'T1',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-MAA-601', flightNumber: '6E 231', airline: 'IndiGo', aircraftType: 'A321', aircraftRegistration: 'VT-IUR',
      airportId: 'APT-MAA', direction: 'DEPARTURE', originCode: 'MAA', destinationCode: 'SIN',
      scheduledDeparture: isoOffset(-30), estimatedDeparture: isoOffset(-30), actualDeparture: isoOffset(-26),
      scheduledArrival: isoOffset(210), estimatedArrival: isoOffset(210), actualArrival: null,
      status: 'IN_FLIGHT', delayMinutes: 0, gateId: 'G-MAA-01', gateNumber: 'M04', terminal: 'T2',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-CCU-701', flightNumber: 'AI 729', airline: 'Air India', aircraftType: 'A320', aircraftRegistration: 'VT-EXR',
      airportId: 'APT-CCU', direction: 'DEPARTURE', originCode: 'CCU', destinationCode: 'GAU',
      scheduledDeparture: isoOffset(-10), estimatedDeparture: isoOffset(-10), actualDeparture: isoOffset(-8),
      scheduledArrival: isoOffset(65), estimatedArrival: isoOffset(65), actualArrival: null,
      status: 'IN_FLIGHT', delayMinutes: 0, gateId: 'G-CCU-01', gateNumber: 'C18', terminal: 'T2',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
    {
      id: 'FLT-COK-801', flightNumber: 'IX 419', airline: 'Air India Express', aircraftType: 'B737', aircraftRegistration: 'VT-BXC',
      airportId: 'APT-COK', direction: 'DEPARTURE', originCode: 'COK', destinationCode: 'DOH',
      scheduledDeparture: isoOffset(20), estimatedDeparture: isoOffset(20), actualDeparture: null,
      scheduledArrival: isoOffset(275), estimatedArrival: isoOffset(275), actualArrival: null,
      status: 'BOARDING', delayMinutes: 0, gateId: 'G-COK-01', gateNumber: 'K06', terminal: 'T3',
      downstreamFlightId: null, isSimulated: true, dataSource: 'SIMULATED', lastUpdated: now, createdAt: now, updatedAt: now,
    },
  ];

  // Synthetic passengers clearly marked as demonstration records
  const passengers: PassengerRecord[] = [
    { id: 'PAX-001', bookingReference: 'ANX-H101', flightId: 'FLT-HYD-102', name: 'Ananya Rao', seatNumber: '12A', contactPhone: '+919848001001', contactEmail: 'ananya.rao@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: 'FLT-BOM-205', connectionFlightNumber: 'AI 645', connectionTimeMinutes: 35, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-50), checkInToken: 'CHK-ANX-H101', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-002', bookingReference: 'ANX-H102', flightId: 'FLT-HYD-102', name: 'Vikram Reddy', seatNumber: '14C', contactPhone: '+919848001002', contactEmail: 'vikram.reddy@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: 'FLT-BOM-201', connectionFlightNumber: 'AI 102', connectionTimeMinutes: 22, specialAssistance: 'Wheelchair (WCHR)', rebookingEligible: true, checkedInAt: isoOffset(-45), checkInToken: 'CHK-ANX-H102', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-003', bookingReference: 'ANX-H103', flightId: 'FLT-HYD-102', name: 'Meera Nair', seatNumber: '04F', contactPhone: '+919848001003', contactEmail: 'meera.nair@example.test', boardingStatus: 'BOOKED', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: null, checkInToken: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-004', bookingReference: 'ANX-H104', flightId: 'FLT-HYD-102', name: 'Karthik Sharma', seatNumber: '18B', contactPhone: '+919848001004', contactEmail: 'karthik.sharma@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: 'FLT-BOM-205', connectionFlightNumber: 'AI 645', connectionTimeMinutes: 40, specialAssistance: 'Unaccompanied Minor', rebookingEligible: true, checkedInAt: isoOffset(-38), checkInToken: 'CHK-ANX-H104', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-005', bookingReference: 'ANX-H105', flightId: 'FLT-HYD-101', name: 'Priya Menon', seatNumber: '09D', contactPhone: '+919848001005', contactEmail: 'priya.menon@example.test', boardingStatus: 'BOARDED', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: false, checkedInAt: isoOffset(-75), checkInToken: 'CHK-ANX-H105', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-006', bookingReference: 'ANX-H106', flightId: 'FLT-HYD-101', name: 'Rohan Kulkarni', seatNumber: '22E', contactPhone: '+919848001006', contactEmail: 'rohan.k@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-60), checkInToken: 'CHK-ANX-H106', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-007', bookingReference: 'ANX-B201', flightId: 'FLT-BOM-201', name: 'Siddharth Joshi', seatNumber: '02A', contactPhone: '+919820002001', contactEmail: 'siddharth.j@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: 'Senior Priority', rebookingEligible: true, checkedInAt: isoOffset(-55), checkInToken: 'CHK-ANX-B201', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-008', bookingReference: 'ANX-B202', flightId: 'FLT-BOM-201', name: 'Neha Deshmukh', seatNumber: '16C', contactPhone: '+919820002002', contactEmail: 'neha.d@example.test', boardingStatus: 'BOOKED', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: null, checkInToken: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-009', bookingReference: 'ANX-B203', flightId: 'FLT-BOM-204', name: 'Arjun Malhotra', seatNumber: '11F', contactPhone: '+919820002003', contactEmail: 'arjun.m@example.test', boardingStatus: 'BOARDED', connectionFlightId: 'FLT-BOM-205', connectionFlightNumber: 'AI 645', connectionTimeMinutes: 38, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-95), checkInToken: 'CHK-ANX-B203', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-010', bookingReference: 'ANX-B204', flightId: 'FLT-BOM-202', name: 'Divya Iyer', seatNumber: '07B', contactPhone: '+919820002004', contactEmail: 'divya.iyer@example.test', boardingStatus: 'BOARDED', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: false, checkedInAt: isoOffset(-80), checkInToken: 'CHK-ANX-B204', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-011', bookingReference: 'ANX-V301', flightId: 'FLT-VTZ-301', name: 'Sravani Devi', seatNumber: '05A', contactPhone: '+919440003001', contactEmail: 'sravani.d@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: 'FLT-HYD-104', connectionFlightNumber: 'QP 1124', connectionTimeMinutes: 30, specialAssistance: null, rebookingEligible: true, checkedInAt: isoOffset(-42), checkInToken: 'CHK-ANX-V301', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-012', bookingReference: 'ANX-V302', flightId: 'FLT-VTZ-301', name: 'Praveen Kumar', seatNumber: '19C', contactPhone: '+919440003002', contactEmail: 'praveen.k@example.test', boardingStatus: 'CHECKED_IN', connectionFlightId: 'FLT-HYD-102', connectionFlightNumber: 'AI 542', connectionTimeMinutes: 25, specialAssistance: 'Medical Oxygen Notice', rebookingEligible: true, checkedInAt: isoOffset(-35), checkInToken: 'CHK-ANX-V302', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-013', bookingReference: 'ANX-V303', flightId: 'FLT-VTZ-302', name: 'Lakshmi Prasad', seatNumber: '08E', contactPhone: '+919440003003', contactEmail: 'lakshmi.p@example.test', boardingStatus: 'BOARDED', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: false, checkedInAt: isoOffset(-100), checkInToken: 'CHK-ANX-V303', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'PAX-014', bookingReference: 'ANX-H107', flightId: 'FLT-HYD-104', name: 'Farhan Siddiqui', seatNumber: '15A', contactPhone: '+919848001007', contactEmail: 'farhan.s@example.test', boardingStatus: 'BOOKED', connectionFlightId: null, connectionFlightNumber: null, connectionTimeMinutes: null, specialAssistance: null, rebookingEligible: true, checkedInAt: null, checkInToken: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
  ];

  // Synthetic baggage records
  const baggage: BaggageRecord[] = [
    {
      id: 'BAG-001', baggageTag: 'AI-780412', passengerId: 'PAX-001', bookingReference: 'ANX-H101', flightId: 'FLT-HYD-102',
      currentStatus: 'Delayed', handlingLocation: 'HYD T1 Make-Up Carousel 3', connectionFlightId: 'FLT-BOM-205', transferRequired: true,
      atRisk: true, riskReason: 'Outbound flight delayed 68 min; tight transfer to AI 645 at BOM', weightKg: 21.4,
      history: [
        { status: 'Checked In', location: 'HYD T1 Counter 14', timestamp: isoOffset(-55), note: 'Tag printed (Synthetic demo record)' },
        { status: 'Screened', location: 'HYD BHS Security Belt 2', timestamp: isoOffset(-48), note: 'Cleared X-ray inspection' },
        { status: 'Delayed', location: 'HYD T1 Make-Up Carousel 3', timestamp: isoOffset(-12), note: 'Held due to departure delay on AI 542' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-002', baggageTag: 'AI-780419', passengerId: 'PAX-002', bookingReference: 'ANX-H102', flightId: 'FLT-HYD-102',
      currentStatus: 'Delayed', handlingLocation: 'HYD T1 Priority Bay A', connectionFlightId: 'FLT-BOM-201', transferRequired: true,
      atRisk: true, riskReason: 'Connection window to AI 102 reduced below 45 min threshold', weightKg: 18.0,
      history: [
        { status: 'Checked In', location: 'HYD T1 Assistance Desk', timestamp: isoOffset(-50), note: 'Priority transfer tag attached' },
        { status: 'Screened', location: 'HYD BHS Security Belt 1', timestamp: isoOffset(-43), note: 'Cleared screening' },
        { status: 'Delayed', location: 'HYD T1 Priority Bay A', timestamp: isoOffset(-10), note: 'Awaiting transfer sequencing' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-003', baggageTag: 'AI-780431', passengerId: 'PAX-004', bookingReference: 'ANX-H104', flightId: 'FLT-HYD-102',
      currentStatus: 'Screened', handlingLocation: 'HYD T1 Sortation Loop B', connectionFlightId: 'FLT-BOM-205', transferRequired: true,
      atRisk: true, riskReason: 'Connection flight transfer requires manual ramp escort', weightKg: 14.5,
      history: [
        { status: 'Checked In', location: 'HYD T1 Counter 16', timestamp: isoOffset(-40), note: 'Unaccompanied minor baggage flag' },
        { status: 'Screened', location: 'HYD T1 Sortation Loop B', timestamp: isoOffset(-32), note: 'Cleared screening' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-004', baggageTag: '6E-504118', passengerId: 'PAX-005', bookingReference: 'ANX-H105', flightId: 'FLT-HYD-101',
      currentStatus: 'Loaded', handlingLocation: 'Aircraft VT-IVH Hold 1', connectionFlightId: null, transferRequired: false,
      atRisk: false, riskReason: null, weightKg: 15.2,
      history: [
        { status: 'Checked In', location: 'HYD T1 Counter 4', timestamp: isoOffset(-78), note: 'Accepted' },
        { status: 'Screened', location: 'HYD BHS Line 3', timestamp: isoOffset(-65), note: 'Cleared' },
        { status: 'Loaded', location: 'Aircraft VT-IVH Hold 1', timestamp: isoOffset(-20), note: 'Manifest confirmed' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-005', baggageTag: 'AI-102881', passengerId: 'PAX-007', bookingReference: 'ANX-B201', flightId: 'FLT-BOM-201',
      currentStatus: 'Screened', handlingLocation: 'BOM T2 Level 3 Sortation', connectionFlightId: null, transferRequired: false,
      atRisk: false, riskReason: null, weightKg: 27.6,
      history: [
        { status: 'Checked In', location: 'BOM T2 Zone D', timestamp: isoOffset(-58), note: 'International baggage tag issued' },
        { status: 'Screened', location: 'BOM T2 Level 3 Sortation', timestamp: isoOffset(-45), note: 'Cleared customs & security scan' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-006', baggageTag: 'UK-996312', passengerId: 'PAX-009', bookingReference: 'ANX-B203', flightId: 'FLT-BOM-204',
      currentStatus: 'In Transit', handlingLocation: 'Inbound Aircraft VT-TNW', connectionFlightId: 'FLT-BOM-205', transferRequired: true,
      atRisk: true, riskReason: 'Inbound delay reduces BOM transfer margin', weightKg: 19.8,
      history: [
        { status: 'Checked In', location: 'DEL T3 Counter 22', timestamp: isoOffset(-95), note: 'Through-checked to DXB' },
        { status: 'Loaded', location: 'Aircraft VT-TNW Aft Hold', timestamp: isoOffset(-65), note: 'Loaded' },
        { status: 'In Transit', location: 'Inbound Aircraft VT-TNW', timestamp: isoOffset(-40), note: 'En route to BOM' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-007', baggageTag: '6E-742904', passengerId: 'PAX-011', bookingReference: 'ANX-V301', flightId: 'FLT-VTZ-301',
      currentStatus: 'Delayed', handlingLocation: 'VTZ T1 Apron Cart 2', connectionFlightId: 'FLT-HYD-104', transferRequired: true,
      atRisk: true, riskReason: 'Flight 6E 742 delayed 36 min; connecting bag flagged at HYD', weightKg: 16.3,
      history: [
        { status: 'Checked In', location: 'VTZ T1 Counter 3', timestamp: isoOffset(-45), note: 'Accepted' },
        { status: 'Screened', location: 'VTZ Security Belt 1', timestamp: isoOffset(-37), note: 'Cleared' },
        { status: 'Delayed', location: 'VTZ T1 Apron Cart 2', timestamp: isoOffset(-15), note: 'Awaiting revised departure slot' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
    {
      id: 'BAG-008', baggageTag: '6E-742911', passengerId: 'PAX-012', bookingReference: 'ANX-V302', flightId: 'FLT-VTZ-301',
      currentStatus: 'Exception', handlingLocation: 'VTZ T1 Manual Inspection Bay', connectionFlightId: 'FLT-HYD-102', transferRequired: true,
      atRisk: true, riskReason: 'Special handling medical bag requires transfer verification', weightKg: 12.1,
      history: [
        { status: 'Checked In', location: 'VTZ T1 Special Desk', timestamp: isoOffset(-38), note: 'Medical notice attached' },
        { status: 'Exception', location: 'VTZ T1 Manual Inspection Bay', timestamp: isoOffset(-20), note: 'Pending transfer clearance' },
      ],
      isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now,
    },
  ];

  // Synthetic crew roster with simulation assumptions
  const crew: CrewRecord[] = [
    { id: 'CRW-001', identifier: 'EMP-HYD-101', name: 'Capt. Rajesh Varma', role: 'CAPTAIN', baseAirportId: 'APT-HYD', assignedFlightId: 'FLT-HYD-102', availability: 'ASSIGNED', dutyStartTime: isoOffset(-480), dutyEndTime: isoOffset(210), dutyHoursElapsed: 8.0, maxDutyHoursLimit: 12, restPeriodHours: 11.5, minRestHoursRequired: 10, qualifications: ['B787', 'A320'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-002', identifier: 'EMP-HYD-102', name: 'FO Aditi Kulkarni', role: 'FIRST_OFFICER', baseAirportId: 'APT-HYD', assignedFlightId: 'FLT-HYD-102', availability: 'ASSIGNED', dutyStartTime: isoOffset(-600), dutyEndTime: isoOffset(150), dutyHoursElapsed: 10.0, maxDutyHoursLimit: 12, restPeriodHours: 10.2, minRestHoursRequired: 10, qualifications: ['B787'], hasDutyWarning: true, warningReason: 'Approaching simulated 12h duty limit after 68m delay', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-003', identifier: 'EMP-HYD-103', name: 'Capt. Suresh Babu', role: 'CAPTAIN', baseAirportId: 'APT-HYD', assignedFlightId: null, availability: 'AVAILABLE', dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 14.0, minRestHoursRequired: 10, qualifications: ['B787', 'A320', 'A321'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-004', identifier: 'EMP-HYD-104', name: 'FO Kavya Rao', role: 'FIRST_OFFICER', baseAirportId: 'APT-HYD', assignedFlightId: null, availability: 'AVAILABLE', dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 12.8, minRestHoursRequired: 10, qualifications: ['B787', 'B737'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-005', identifier: 'EMP-HYD-105', name: 'Purser Sneha Pillai', role: 'PURSER', baseAirportId: 'APT-HYD', assignedFlightId: 'FLT-HYD-101', availability: 'ASSIGNED', dutyStartTime: isoOffset(-180), dutyEndTime: isoOffset(300), dutyHoursElapsed: 3.0, maxDutyHoursLimit: 12, restPeriodHours: 13.0, minRestHoursRequired: 10, qualifications: ['A320', 'A321'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-006', identifier: 'EMP-BOM-201', name: 'Capt. Sameer Gokhale', role: 'CAPTAIN', baseAirportId: 'APT-BOM', assignedFlightId: 'FLT-BOM-201', availability: 'ASSIGNED', dutyStartTime: isoOffset(-240), dutyEndTime: isoOffset(360), dutyHoursElapsed: 4.0, maxDutyHoursLimit: 12, restPeriodHours: 16.0, minRestHoursRequired: 10, qualifications: ['B787'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-007', identifier: 'EMP-BOM-202', name: 'FO Tanvi Patil', role: 'FIRST_OFFICER', baseAirportId: 'APT-BOM', assignedFlightId: null, availability: 'AVAILABLE', dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 15.0, minRestHoursRequired: 10, qualifications: ['A320', 'B737', 'B787'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-008', identifier: 'EMP-BOM-203', name: 'CC Rohit Sawant', role: 'CABIN_CREW', baseAirportId: 'APT-BOM', assignedFlightId: null, availability: 'REST', dutyStartTime: isoOffset(-900), dutyEndTime: isoOffset(-180), dutyHoursElapsed: 12.0, maxDutyHoursLimit: 12, restPeriodHours: 3.0, minRestHoursRequired: 10, qualifications: ['A320', 'B787'], hasDutyWarning: true, warningReason: 'Mandatory simulated rest period not completed (3.0h / 10h)', isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-009', identifier: 'EMP-VTZ-301', name: 'Capt. Naveen Chandra', role: 'CAPTAIN', baseAirportId: 'APT-VTZ', assignedFlightId: 'FLT-VTZ-301', availability: 'ASSIGNED', dutyStartTime: isoOffset(-300), dutyEndTime: isoOffset(240), dutyHoursElapsed: 5.0, maxDutyHoursLimit: 12, restPeriodHours: 11.0, minRestHoursRequired: 10, qualifications: ['A320', 'ATR72'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-010', identifier: 'EMP-VTZ-302', name: 'FO Harika Naidu', role: 'FIRST_OFFICER', baseAirportId: 'APT-VTZ', assignedFlightId: null, availability: 'AVAILABLE', dutyStartTime: null, dutyEndTime: null, dutyHoursElapsed: 0, maxDutyHoursLimit: 12, restPeriodHours: 13.5, minRestHoursRequired: 10, qualifications: ['A320', 'B737'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
    { id: 'CRW-011', identifier: 'EMP-VTZ-303', name: 'Purser Deepak Rao', role: 'PURSER', baseAirportId: 'APT-VTZ', assignedFlightId: 'FLT-VTZ-301', availability: 'ASSIGNED', dutyStartTime: isoOffset(-150), dutyEndTime: isoOffset(270), dutyHoursElapsed: 2.5, maxDutyHoursLimit: 12, restPeriodHours: 12.0, minRestHoursRequired: 10, qualifications: ['A320', 'A321'], hasDutyWarning: false, warningReason: null, isSimulated: true, dataSource: 'SIMULATED', createdAt: now, updatedAt: now },
  ];

  // Initial detected disruptions matching seeded delayed flights
  const disruptions: DisruptionRecord[] = [
    {
      id: 'DIS-HYD-001',
      flightId: 'FLT-HYD-102',
      flightNumber: 'AI 542',
      airportId: 'APT-HYD',
      airportCode: 'HYD',
      disruptionType: 'FLIGHT_DELAY',
      severity: 'HIGH',
      description: 'Flight AI 542 (HYD → BOM) delayed 68 minutes. High connection impact and crew duty margin warning detected.',
      detectionTimestamp: now,
      evidenceSource: 'Deterministic Delay Engine (Threshold: 60–119 min = HIGH)',
      status: 'ACTIVE',
      operationalImpact: '4 passengers impacted (3 connecting), 3 baggage records at risk, FO approaching 12h simulated duty limit.',
      isSimulated: true,
      simulationScenario: null,
      dataSource: 'SIMULATED',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'DIS-BOM-001',
      flightId: 'FLT-BOM-201',
      flightNumber: 'AI 102',
      airportId: 'APT-BOM',
      airportCode: 'BOM',
      disruptionType: 'FLIGHT_DELAY',
      severity: 'MEDIUM',
      description: 'Flight AI 102 (BOM → LHR) delayed 47 minutes. International wide-body stand occupancy extended.',
      detectionTimestamp: now,
      evidenceSource: 'Deterministic Delay Engine (Threshold: 30–59 min = MEDIUM)',
      status: 'ACTIVE',
      operationalImpact: '2 passengers impacted (1 senior priority), Gate 42 occupancy extended.',
      isSimulated: true,
      simulationScenario: null,
      dataSource: 'SIMULATED',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'DIS-VTZ-001',
      flightId: 'FLT-VTZ-301',
      flightNumber: '6E 742',
      airportId: 'APT-VTZ',
      airportCode: 'VTZ',
      disruptionType: 'FLIGHT_DELAY',
      severity: 'MEDIUM',
      description: 'Flight 6E 742 (VTZ → HYD) delayed 36 minutes. Transfer baggage exception flagged at VTZ.',
      detectionTimestamp: now,
      evidenceSource: 'Deterministic Delay Engine (Threshold: 30–59 min = MEDIUM)',
      status: 'ACTIVE',
      operationalImpact: '2 connecting passengers impacted, 1 medical baggage record in manual inspection.',
      isSimulated: true,
      simulationScenario: null,
      dataSource: 'SIMULATED',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      timestamp: now,
      actorId: null,
      actorEmail: 'system@aeronexus.local',
      actorRole: 'SYSTEM',
      action: 'INITIALIZE_DIGITAL_TWIN',
      category: 'DATA_SYNC',
      resourceType: 'SYSTEM',
      resourceId: 'INDIA-HUB-NETWORK',
      details: `Seeded ${airports.length} aeronautical airport references (42 Indian airports + 4 international hubs) and clearly labeled synthetic operational records.`,
      outcome: 'SUCCESS',
    },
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
      disruptions: structuredClone(disruptions),
    },
  };
}

let dbCache: DatabaseSchema | null = null;

function ensureDataDir(): boolean {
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

function ensureSeededAirports(db: DatabaseSchema): boolean {
  const existingCodes = new Set(db.airports.map((a) => a.code));
  const seedAirports = buildSeedAirports(new Date().toISOString());
  let changed = false;
  for (const apt of seedAirports) {
    if (!existingCodes.has(apt.code)) {
      db.airports.push(apt);
      changed = true;
    }
  }
  return changed;
}

export function getDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      dbCache = JSON.parse(raw) as DatabaseSchema;
      if (!dbCache.settings) dbCache.settings = DEFAULT_SETTINGS;
      if (!dbCache.baselineSnapshot) {
        dbCache.baselineSnapshot = {
          flights: structuredClone(dbCache.flights),
          gates: structuredClone(dbCache.gates),
          crew: structuredClone(dbCache.crew),
          passengers: structuredClone(dbCache.passengers),
          baggage: structuredClone(dbCache.baggage),
          disruptions: structuredClone(dbCache.disruptions),
        };
      }
      if (ensureSeededAirports(dbCache)) {
        saveDb();
      }
      return dbCache;
    } catch {
      // Fall back to clean seed if file was corrupted
    }
  }
  dbCache = buildSeedData();
  saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache || !ensureDataDir()) return;
  try {
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(dbCache, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch {
    // Keep operating in-memory on read-only serverless filesystems
    persistenceDisabled = true;
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function addAuditLog(
  entry: Omit<AuditLogRecord, 'id' | 'timestamp'>,
): AuditLogRecord {
  const db = getDb();
  const record: AuditLogRecord = {
    ...entry,
    id: generateId('AUD'),
    timestamp: new Date().toISOString(),
  };
  db.auditLogs.unshift(record);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  saveDb();
  return record;
}

export function resetSimulationsToBaseline(): { restoredFlights: number; clearedSimulations: number } {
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
