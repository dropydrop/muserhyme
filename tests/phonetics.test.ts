import test from "node:test";
import assert from "node:assert/strict";
import {
  LEXIQUE_CONSONANTS,
  LEXIQUE_SEMIVOWELS,
  LEXIQUE_VOWELS,
  getPhonemeClass,
  isLexiquePhoneme,
  isValidPhonemeSequence,
  tokenizePhonemes,
} from "../lib/phonetics";
import { normalizeWord } from "../lib/normalize";

test("l'inventaire documenté Lexique 3 est complet et sans chevauchement", () => {
  assert.equal(LEXIQUE_VOWELS.size, 16);
  assert.equal(LEXIQUE_SEMIVOWELS.size, 3);
  assert.equal(LEXIQUE_CONSONANTS.size, 19);
  for (const symbol of LEXIQUE_VOWELS) {
    assert.equal(getPhonemeClass(symbol), "vowel", symbol);
  }
  for (const symbol of LEXIQUE_SEMIVOWELS) {
    assert.equal(getPhonemeClass(symbol), "semivowel", symbol);
  }
  for (const symbol of LEXIQUE_CONSONANTS) {
    assert.equal(getPhonemeClass(symbol), "consonant", symbol);
  }
});

test("les symboles multi-caractères apparents restent des phonèmes uniques", () => {
  assert.equal(getPhonemeClass("§"), "vowel");
  assert.equal(getPhonemeClass("@"), "vowel");
  assert.equal(getPhonemeClass("°"), "vowel");
  assert.equal(getPhonemeClass("3"), "vowel");
  assert.equal(getPhonemeClass("E"), "vowel");
  assert.equal(getPhonemeClass("O"), "vowel");
  assert.equal(getPhonemeClass("2"), "vowel");
  assert.equal(getPhonemeClass("9"), "vowel");
  assert.equal(getPhonemeClass("5"), "vowel");
  assert.equal(getPhonemeClass("1"), "vowel");
  assert.equal(getPhonemeClass("8"), "semivowel");
  assert.equal(getPhonemeClass("R"), "consonant");
  assert.equal(getPhonemeClass("S"), "consonant");
  assert.equal(getPhonemeClass("Z"), "consonant");
  assert.equal(getPhonemeClass("N"), "consonant");
  assert.equal(getPhonemeClass("G"), "consonant");
  assert.equal(getPhonemeClass("x"), "consonant");
});

test("tokenizePhonemes ne découpe pas les symboles composés", () => {
  assert.deepEqual(tokenizePhonemes("b§ZuR"), ["b", "§", "Z", "u", "R"]);
  assert.deepEqual(tokenizePhonemes("S°m5"), ["S", "°", "m", "5"]);
  assert.deepEqual(tokenizePhonemes("9j"), ["9", "j"]);
  assert.deepEqual(tokenizePhonemes("5posibl"), ["5", "p", "o", "s", "i", "b", "l"]);
});

test("isValidPhonemeSequence refuse les séquences vides ou hors inventaire", () => {
  assert.equal(isValidPhonemeSequence("b§ZuR"), true);
  assert.equal(isValidPhonemeSequence("a"), true);
  assert.equal(isValidPhonemeSequence(""), false);
  assert.equal(isValidPhonemeSequence("bonjour"), false);
  assert.equal(isValidPhonemeSequence("b§?"), false);
  assert.equal(isValidPhonemeSequence("b §"), false);
  assert.equal(isLexiquePhoneme("€"), false);
});

test("normalizeWord conserve les accents et applique NFC + minuscules", () => {
  assert.equal(normalizeWord("  ÉTÉ "), "été");
  assert.equal(normalizeWord("cafe\u0301"), "café");
  assert.notEqual(normalizeWord("café"), normalizeWord("cafe"));
});
