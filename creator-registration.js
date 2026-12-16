const { Country, State } = require('country-state-city');

function creatorDetails(body) {
  const instagram=require('./instagram-profile').instagramProfile(body.instagramUrl);
  const country = Country.getCountryByCode(body.country);
  const states = State.getStatesOfCountry(body.country);
  if (!country || (states.length && !states.some(state => state.isoCode === body.state))) throw Error('Select a country and its state or region.');
  for (const key of ['whatsapp','phone']) if (!/^\+?[\d\s()-]{7,25}$/.test(body[key] || '')) throw Error('Enter valid WhatsApp and phone numbers.');
  if (!String(body.city || '').trim()) throw Error('Enter your city.');
  const birth = new Date(body.dob);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.dob || '') || !Number.isFinite(+birth) || birth.toISOString().slice(0,10) !== body.dob || birth > new Date()) throw Error('Enter a valid date of birth.');
  if (body.password !== body.confirmPassword) throw Error('Passwords do not match.');
  return { ...instagram,...require('./instagram-profile').profileUsername(body.username,instagram.handle), countryName: country.name, stateName: states.find(state => state.isoCode === body.state)?.name || 'Not applicable' };
}

function whatsappApplication(body, applicationId) {
  const message = ['CreoMela creator application', `Application: ${applicationId}`, `Name: ${body.name}`, `Username: @${body.handle}`, `Instagram: ${body.instagramUrl}`, `WhatsApp: ${body.whatsapp}`, `Phone: ${body.phone}`, `Email: ${body.email}`, `Country: ${body.countryName}`, `State: ${body.stateName}`, `City: ${body.city}`, `Date of birth: ${body.dob}`, 'Status: Active'].join('\n');
  return 'https://wa.me/66942033973?text=' + encodeURIComponent(message);
}
module.exports = { creatorDetails, whatsappApplication };
