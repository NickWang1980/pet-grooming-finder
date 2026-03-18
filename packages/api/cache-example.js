// Simple example to verify cache key generation
function generateKey(businessName, postcode) {
  const normalizedName = businessName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normalizedPostcode = postcode.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${normalizedName}_${normalizedPostcode}`;
}

// Test cases
const testCases = [
  ['Fluffy Paws Grooming & Spa', 'SW1A 1AA', 'fluffypawsgroomingspa_sw1a1aa'],
  ['Bob\'s Pet Care!', 'M1 1AA', 'bobspetcare_m11aa'],
  ['The Dog House - Premium Grooming', 'E1 6AN', 'thedoghousepremiumgrooming_e16an']
];

console.log('🔑 Cache Key Generation Test\n');

testCases.forEach(([business, postcode, expected], index) => {
  const actual = generateKey(business, postcode);
  const passed = actual === expected;
  
  console.log(`Test ${index + 1}: ${passed ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`  Business: "${business}"`);
  console.log(`  Postcode: "${postcode}"`);
  console.log(`  Expected: "${expected}"`);
  console.log(`  Actual:   "${actual}"`);
  console.log('');
});

console.log('🎯 All cache key generation tests completed!');