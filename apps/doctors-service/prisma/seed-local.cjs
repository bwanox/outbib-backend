// Explicit, non-destructive fixture for the dedicated localhost demo database only.
const { PrismaClient } = require('.prisma/client');
const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '18080' || url.pathname !== '/outbib_doctors') {
  throw new Error('Seed requires the dedicated 127.0.0.1:18080/outbib_doctors database');
}
const prisma = new PrismaClient();
const doctors = [
  { id: 'demo-rabat-pediatrician', name: 'Dr. Fictional Amina', address: '1 Example Street', city: 'Rabat', latitude: 34.02, longitude: -6.83, specialties: ['Pediatrician'], languages: ['Arabic', 'French'], insurance: [], bio: 'Fictional demonstration profile; not a real clinician.', isFeatured: true },
  { id: 'demo-rabat-dentist', name: 'Dr. Fictional Sami', address: '2 Example Street', city: 'Rabat', latitude: 34.01, longitude: -6.84, specialties: ['Dentist'], languages: ['French'], insurance: [], bio: 'Fictional demonstration profile; not a real clinician.' },
  { id: 'demo-casablanca-cardiologist', name: 'Dr. Fictional Lina', address: '3 Example Street', city: 'Casablanca', latitude: 33.57, longitude: -7.59, specialties: ['Cardiologist'], languages: ['Arabic'], insurance: [], bio: 'Fictional demonstration profile; not a real clinician.' },
  { id: 'demo-rabat-dermatologist', name: 'Dr. Fictional Youssef', address: '4 Example Street', city: 'Rabat', latitude: 34.03, longitude: -6.82, specialties: ['Dermatologist'], languages: ['English'], insurance: [], bio: 'Fictional demonstration profile; not a real clinician.' },
];
prisma.doctor.createMany({ data: doctors, skipDuplicates: true })
  .then(result => console.log(`Inserted ${result.count} fictional doctors (existing IDs untouched).`))
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
