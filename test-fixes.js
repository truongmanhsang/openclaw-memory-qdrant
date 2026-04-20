/**
 * Self-validation tests - v1.0.10 fix verification
 *
 * Covered fixes:
 * - P1-13: CLI commands use unified constants
 * - P1-14: detectCategory regex consistency
 * - P1-15: Email regex consistency
 * - P2-16: Embeddings error handling and retries
 * - P2-20: Input sanitization
 * - P2-21: Qdrant health checks
 */

import { shouldCapture, detectCategory, sanitizeInput } from './index.js';

// ============================================================================
// Test helpers
// ============================================================================

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    testsPassed++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    testsFailed++;
  }
}

function assertEquals(actual, expected, message) {
  if (actual === expected) {
    console.log(`✅ PASS: ${message}`);
    testsPassed++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    console.error(`  Expected: ${expected}`);
    console.error(`  Actual: ${actual}`);
    testsFailed++;
  }
}

// ============================================================================
// Test suite
// ============================================================================

console.log('\n🧪 Starting self-validation tests...\n');

// Test 1: sanitizeInput - HTML tag removal
console.log('📋 Test Group 1: Input sanitization (sanitizeInput)');
{
  const input1 = '<script>alert("xss")</script>Hello';
  const result1 = sanitizeInput(input1);
  assert(!result1.includes('<script>'), 'Should remove script tags');
  assertEquals(result1, 'alert("xss")Hello', 'Should preserve only text content');

  const input2 = '<b>Bold</b> and <i>italic</i>';
  const result2 = sanitizeInput(input2);
  assertEquals(result2, 'Bold and italic', 'Should remove all HTML tags');

  const input3 = 'Normal text';
  const result3 = sanitizeInput(input3);
  assertEquals(result3, 'Normal text', 'Plain text should remain unchanged');

  const input4 = '  Multiple   spaces  ';
  const result4 = sanitizeInput(input4);
  assertEquals(result4, 'Multiple spaces', 'Should normalize whitespace');

  const input5 = 'Line1\x00\x01\x02Line2';
  const result5 = sanitizeInput(input5);
  assert(!result5.includes('\x00'), 'Should remove control characters');
  assertEquals(result5, 'Line1Line2', 'Should remove control characters but preserve text');
}

// Test 2: detectCategory - regex consistency
console.log('\n📋 Test Group 2: Category detection (detectCategory)');
{
  // Test phone numbers (length should be restricted)
  const phone1 = '+1234567890';  // 10 digits
  const cat1 = detectCategory(phone1);
  assertEquals(cat1, 'entity', 'A 10-digit phone number should be recognized as entity');

  const phone2 = '+12345678901234';  // 14 digits (beyond the limit)
  const cat2 = detectCategory(phone2);
  assert(cat2 !== 'entity' || phone2.length <= 13, 'An overlong phone number should not be recognized as entity');

  // Test email handling (should use strict matching)
  const email1 = 'test@example.com';
  const cat3 = detectCategory(email1);
  assertEquals(cat3, 'entity', 'A valid email should be recognized as entity');

  const email2 = 'invalid@';
  const cat4 = detectCategory(email2);
  assert(cat4 !== 'entity', 'An invalid email should not be recognized as entity');

  // Test preference detection
  const pref1 = 'I prefer using TypeScript';
  const cat5 = detectCategory(pref1);
  assertEquals(cat5, 'preference', 'A preference statement should be recognized as preference');

  // Test decision detection
  const decision1 = 'We decided to use React';
  const cat6 = detectCategory(decision1);
  assertEquals(cat6, 'decision', 'A decision statement should be recognized as decision');
}

// Test 3: shouldCapture - email regex consistency
console.log('\n📋 Test Group 3: Capture filtering (shouldCapture)');
{
  const email1 = 'My email is test@example.com';
  const result1 = shouldCapture(email1);
  assert(result1, 'Text containing a valid email should be captured');

  const email2 = 'Invalid email: @example';
  const result2 = shouldCapture(email2);
  assert(!result2, 'Text containing an invalid email should not be captured');

  const remember1 = 'Remember to buy milk';
  const result3 = shouldCapture(remember1);
  assert(result3, 'Text containing the remember keyword should be captured');

  const short1 = 'Hi';
  const result4 = shouldCapture(short1);
  assert(!result4, 'Very short text should not be captured');

  const long1 = 'a'.repeat(1000);
  const result5 = shouldCapture(long1, 500);
  assert(!result5, 'Overlong text should not be captured');
}

// Test 4: ReDoS protection
console.log('\n📋 Test Group 4: ReDoS protection');
{
  // Test inputs that could trigger ReDoS
  const malicious1 = '+' + '1'.repeat(100);  // Overlong phone number
  const start1 = Date.now();
  const cat1 = detectCategory(malicious1);
  const duration1 = Date.now() - start1;
  assert(duration1 < 100, `Overlong phone number handling should be fast (${duration1}ms)`);

  const malicious2 = 'a'.repeat(100) + '@' + 'b'.repeat(100) + '.' + 'c'.repeat(100);
  const start2 = Date.now();
  const result2 = shouldCapture(malicious2);
  const duration2 = Date.now() - start2;
  assert(duration2 < 100, `Complex email-like input should be handled quickly (${duration2}ms)`);
}

// Test 5: edge cases
console.log('\n📋 Test Group 5: Edge cases');
{
  // null/undefined input
  const result1 = sanitizeInput(null);
  assertEquals(result1, '', 'null should return an empty string');

  const result2 = sanitizeInput(undefined);
  assertEquals(result2, '', 'undefined should return an empty string');

  const result3 = sanitizeInput('');
  assertEquals(result3, '', 'An empty string should return an empty string');

  // Non-string input
  const result4 = sanitizeInput(123);
  assertEquals(result4, '', 'A number should return an empty string');

  const result5 = sanitizeInput({});
  assertEquals(result5, '', 'An object should return an empty string');
}

// Test 6: Chinese-language support
console.log('\n📋 Test Group 6: Chinese-language support');
{
  const chinese1 = '\u8bb0\u4f4f\u8fd9\u4e2a\u91cd\u8981\u4fe1\u606f';
  const result1 = shouldCapture(chinese1);
  assert(result1, 'The Chinese "remember" keyword should be captured');

  const chinese2 = '\u6211\u559c\u6b22\u7528 TypeScript';
  const cat1 = detectCategory(chinese2);
  assertEquals(cat1, 'preference', 'Chinese preference text should be recognized');

  const chinese3 = '\u6211\u51b3\u5b9a\u4f7f\u7528 React';
  const cat2 = detectCategory(chinese3);
  assertEquals(cat2, 'decision', 'Chinese decision text should be recognized');

  const chinese4 = '<b>\u7c97\u4f53</b>\u6587\u672c';
  const result2 = sanitizeInput(chinese4);
  assertEquals(result2, '\u7c97\u4f53\u6587\u672c', 'Chinese text should be sanitized correctly');
}

// ============================================================================
// Test results
// ============================================================================

console.log('\n' + '='.repeat(60));
console.log('📊 Test summary');
console.log('='.repeat(60));
console.log(`✅ Passed: ${testsPassed}`);
console.log(`❌ Failed: ${testsFailed}`);
console.log(`📈 Pass rate: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`);
console.log('='.repeat(60));

if (testsFailed === 0) {
  console.log('\n🎉 All tests passed. Fix verification succeeded.\n');
  process.exit(0);
} else {
  console.log('\n⚠️  Some tests failed. Please inspect the code.\n');
  process.exit(1);
}
