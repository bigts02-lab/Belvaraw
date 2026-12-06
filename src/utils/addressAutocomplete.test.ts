import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySuggestionToCheckoutForm,
  getCountryOptionsWithSelection,
  hasSavedShippingInfo,
  mergeSavedShippingIntoForm,
  normalizeCountryName,
  normalizeNominatimResults,
  normalizePhotonFeatures,
  sanitizeSavedShippingInfo,
  WORLDWIDE_COUNTRIES_LIST,
} from './addressAutocomplete';
import type { CheckoutFormState } from '../types';

const BASE_FORM: CheckoutFormState = {
  customerName: 'Amara Okafor',
  customerEmail: 'amara@example.com',
  customerPhone: '+234 809 555 0144',
  shippingAddress: '',
  city: '',
  country: 'Nigeria',
  postalCode: '',
  paymentMethod: 'paystack',
};

test('WORLDWIDE_COUNTRIES_LIST covers countries across all continents', () => {
  assert.ok(WORLDWIDE_COUNTRIES_LIST.length >= 190);
  for (const country of [
    'Nigeria',
    'United Kingdom',
    'United States',
    'Japan',
    'Brazil',
    'India',
    'Australia',
    'Germany',
    'United Arab Emirates',
    'South Africa',
  ]) {
    assert.ok(WORLDWIDE_COUNTRIES_LIST.includes(country), `Missing ${country}`);
  }
});

test('normalizeCountryName resolves common international aliases', () => {
  assert.equal(normalizeCountryName('United States of America'), 'United States');
  assert.equal(normalizeCountryName('UK'), 'United Kingdom');
  assert.equal(normalizeCountryName('Türkiye'), 'Turkey');
  assert.equal(normalizeCountryName('Brasil'), 'Brazil');
  assert.equal(normalizeCountryName('Nigeria'), 'Nigeria');
});

test('normalizePhotonFeatures parses worldwide addresses and deduplicates cleanly', () => {
  const suggestions = normalizePhotonFeatures([
    {
      properties: {
        osm_id: 101,
        osm_type: 'W',
        housenumber: '10',
        street: 'Downing Street',
        city: 'London',
        postcode: 'SW1A 2AA',
        country: 'United Kingdom',
        countrycode: 'gb',
      },
    },
    {
      properties: {
        osm_id: 102,
        osm_type: 'W',
        housenumber: '10',
        street: 'Downing Street',
        city: 'London',
        postcode: 'SW1A 2AA',
        country: 'United Kingdom',
        countrycode: 'gb',
      },
    },
    {
      properties: {
        osm_id: 202,
        osm_type: 'N',
        name: 'Shibuya Crossing',
        street: 'Dogenzaka',
        city: 'Tokyo',
        postcode: '150-0043',
        country: 'Japan',
        countrycode: 'jp',
      },
    },
  ]);

  assert.equal(suggestions.length, 2);
  assert.equal(suggestions[0].streetAddress, '10 Downing Street');
  assert.equal(suggestions[0].city, 'London');
  assert.equal(suggestions[0].postalCode, 'SW1A 2AA');
  assert.equal(suggestions[0].country, 'United Kingdom');
  assert.equal(suggestions[0].countryCode, 'GB');
  assert.equal(suggestions[1].city, 'Tokyo');
  assert.equal(suggestions[1].country, 'Japan');
});

test('normalizeNominatimResults parses fallback worldwide addresses accurately', () => {
  const suggestions = normalizeNominatimResults([
    {
      place_id: 5001,
      display_name: '14 Bourdillon Road, Ikoyi, Lagos, 106104, Nigeria',
      address: {
        house_number: '14',
        road: 'Bourdillon Road',
        suburb: 'Ikoyi',
        city: 'Lagos',
        postcode: '106104',
        country: 'Nigeria',
        country_code: 'ng',
      },
    },
  ]);

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].streetAddress, '14 Bourdillon Road');
  assert.equal(suggestions[0].city, 'Lagos');
  assert.equal(suggestions[0].postalCode, '106104');
  assert.equal(suggestions[0].country, 'Nigeria');
  assert.equal(suggestions[0].countryCode, 'NG');
});

test('applySuggestionToCheckoutForm updates address fields without clobbering customer identity', () => {
  const next = applySuggestionToCheckoutForm(BASE_FORM, {
    id: 'photon-1',
    label: '221B Baker Street, London, NW1 6XE, United Kingdom',
    streetAddress: '221B Baker Street',
    city: 'London',
    postalCode: 'NW1 6XE',
    country: 'United Kingdom',
    countryCode: 'GB',
    source: 'photon',
  });

  assert.equal(next.customerName, 'Amara Okafor');
  assert.equal(next.customerEmail, 'amara@example.com');
  assert.equal(next.shippingAddress, '221B Baker Street');
  assert.equal(next.city, 'London');
  assert.equal(next.postalCode, 'NW1 6XE');
  assert.equal(next.country, 'United Kingdom');
});

test('sanitizeSavedShippingInfo & mergeSavedShippingIntoForm persist and auto-fill returning customers', () => {
  const saved = sanitizeSavedShippingInfo({
    customerName: '  Tunde Balogun ',
    customerEmail: 'tunde@example.com',
    customerPhone: '+44 7700 900123',
    shippingAddress: '10 Shoreditch High Street',
    city: 'London',
    country: 'UK',
    postalCode: 'E1 6PG',
  });

  assert.ok(saved);
  assert.equal(hasSavedShippingInfo(saved), true);
  assert.equal(saved.country, 'United Kingdom');

  const emptyForm: CheckoutFormState = {
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    shippingAddress: '',
    city: '',
    country: '',
    postalCode: '',
    paymentMethod: 'stripe',
  };

  const filled = mergeSavedShippingIntoForm(emptyForm, saved, 'Nigeria');
  assert.equal(filled.customerName, 'Tunde Balogun');
  assert.equal(filled.customerEmail, 'tunde@example.com');
  assert.equal(filled.customerPhone, '+44 7700 900123');
  assert.equal(filled.shippingAddress, '10 Shoreditch High Street');
  assert.equal(filled.city, 'London');
  assert.equal(filled.country, 'United Kingdom');
  assert.equal(filled.postalCode, 'E1 6PG');
});

test('getCountryOptionsWithSelection includes custom territory if not already listed', () => {
  const withCustom = getCountryOptionsWithSelection('Faroe Islands');
  assert.equal(withCustom[0], 'Faroe Islands');
  assert.ok(withCustom.includes('Nigeria'));
});
