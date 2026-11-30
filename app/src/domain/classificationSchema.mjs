import categories from './skillCategories.json' with {type: 'json'};

export function validateClassification(question, classification) {
  const allowed = Object.hasOwn(categories, question.section) ? categories[question.section] : [];
  if (!classification || !allowed.includes(classification.category)) {
    throw new Error(`Missing or invalid category for ${question.id} (${question.section})`);
  }
  if (classification.review !== undefined &&
      (typeof classification.review !== 'string' || !classification.review.trim())) {
    throw new Error(`Invalid classification review reason for ${question.id}`);
  }
}

export function validateClassificationIndex(index, bank, manifest) {
  if (index?.schemaVersion !== 1 || index.releaseId !== bank.releaseId ||
      index.bankChecksum !== manifest.checksum || !index.items ||
      typeof index.items !== 'object' || Array.isArray(index.items)) {
    throw new Error('Classification index does not match the bank release');
  }
  for (const question of bank.questions) {
    if (!Object.hasOwn(index.items, question.id)) {
      throw new Error(`Missing category for ${question.id}`);
    }
    validateClassification(question, index.items[question.id]);
  }
  if (Object.keys(index.items).length !== bank.questions.length) {
    throw new Error('Unexpected question IDs in classification index');
  }
  return index.items;
}
