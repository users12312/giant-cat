import {
  GROWTH,
  newGrowthState,
  applyFood,
  applyTime,
  currentSize,
  stageOfSize,
  foodNeededForSize,
} from '../shared/growth.ts';

// KST hourly activity weights (hour 0..23)
const hourlyWeights = [
  1, 1, 0.5, 0.3, 0.3, 0.5, 1, 2, 3, 3, 3, 3, 4, 3, 3, 3, 4, 5, 6, 8, 10,
  10, 8, 4,
];

// Normalize weights to sum to 1
const totalWeight = hourlyWeights.reduce((a, b) => a + b, 0);
const normalizedWeights = hourlyWeights.map((w) => w / totalWeight);

interface SimResult {
  playerCount: number;
  finalSize: number;
  finalStage: number;
  peakSize: number;
  totalFood: number;
}

function runSimulation(playerCount: number): SimResult {
  let state = newGrowthState();
  let peakSize = currentSize(state);
  let totalFood = 0;

  // Simulate 24 hours
  for (let hour = 0; hour < 24; hour++) {
    // Each player feeds 100 food per day total, distributed by weight
    const foodThisHour = playerCount * 100 * normalizedWeights[hour];
    totalFood += foodThisHour;

    // Apply food
    state = applyFood(state, foodThisHour);
    const sizeAfterFood = currentSize(state);
    peakSize = Math.max(peakSize, sizeAfterFood);

    // Apply time (3600 seconds = 1 hour)
    state = applyTime(state, 3600);
  }

  const finalSize = currentSize(state);
  const finalStage = stageOfSize(finalSize);

  return {
    playerCount,
    finalSize,
    finalStage,
    peakSize,
    totalFood,
  };
}

function simulateHourly(playerCount: number): Array<{
  hour: number;
  size: number;
  stage: number;
}> {
  let state = newGrowthState();
  const results = [];

  for (let hour = 0; hour < 24; hour++) {
    const foodThisHour = playerCount * 100 * normalizedWeights[hour];
    state = applyFood(state, foodThisHour);
    state = applyTime(state, 3600);

    const size = currentSize(state);
    const stage = stageOfSize(size);
    results.push({ hour, size, stage });
  }

  return results;
}

function formatNumber(n: number, decimals: number = 2): string {
  if (Number.isInteger(n)) {
    return n.toString();
  }
  return n.toFixed(decimals);
}

// Main simulation
console.log('=== 거대 고양이 성장 시뮬레이션 ===\n');

const playerCounts = [100, 300, 1000, 3000, 10000];
const results: SimResult[] = [];

for (const playerCount of playerCounts) {
  const result = runSimulation(playerCount);
  results.push(result);
}

// Print summary table
console.log('| 플레이어 수 | 최종 크기 | 최종 단계 | 최고 크기 | 총 음식 |');
console.log('|------------|---------|---------|---------|--------|');
for (const result of results) {
  console.log(
    `| ${result.playerCount} | ${formatNumber(result.finalSize, 2)} | ${result.finalStage} | ${formatNumber(result.peakSize, 2)} | ${formatNumber(result.totalFood, 0)} |`
  );
}

// Print hourly breakdown for 1000 players
console.log('\n=== 1000 플레이어 시간별 진행 ===\n');
const hourlyData = simulateHourly(1000);
console.log('| 시간 | 크기 | 단계 |');
console.log('|-----|------|------|');
for (const data of hourlyData) {
  console.log(`| ${data.hour} | ${formatNumber(data.size, 2)} | ${data.stage} |`);
}

// Print reference table
console.log('\n=== 참고: 크기별 필요 음식량 ===\n');
const referenceSizes = [1.5, 2, 3, 5, 8, 12, 20];
console.log('| 크기 | 필요 음식 |');
console.log('|-----|----------|');
for (const size of referenceSizes) {
  const food = foodNeededForSize(size);
  console.log(`| ${size} | ${formatNumber(food, 0)} |`);
}
