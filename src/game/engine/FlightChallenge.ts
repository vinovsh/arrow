import type {CollisionDetector} from './CollisionDetector';

export interface GoldTarget {
  index: number;
  budget: number;
  prerequisites: number[];
}

export const GOLD_POINTS = 150;

/**
 * One edge per distinct path in the whole exit lane, including distant blockers.
 * The same map drives the optional gold objective and exact single-move unlocks.
 * Built once per board. Every edge disappears when its blocker leaves.
 */
export class FlightChallenge {
  readonly blockers: number[][];
  private readonly dependents: number[][];
  readonly gold?: GoldTarget;
  released: number[] = [];
  chain = 0;
  bestChain = 0;
  linkPoints = 0;
  moves = 0;
  goldWon = false;
  lastGain = 0;

  constructor(detector: CollisionDetector, levelId: number) {
    this.dependents = detector.arrows.map(() => []);
    this.blockers = detector.arrows.map((_, i) => {
      const unique = new Set<number>();
      for (const point of detector.corridorCells(i)) {
        const owner = detector.occupancy[point.y * detector.gridSize + point.x] - 1;
        if (owner >= 0 && owner !== i) {
          unique.add(owner);
        }
      }
      for (const owner of unique) {
        this.dependents[owner].push(i);
      }
      return [...unique];
    });
    if (levelId >= 5 && levelId % 5 === 0) {
      this.gold = this.pickGold(levelId);
    }
  }

  /** Removing the transitive prerequisites, in legal order, is necessary and sufficient. */
  private pickGold(id: number): GoldTarget | undefined {
    const size = this.blockers.length;
    const final = id % 25 === 0;
    const target = Math.round(size * (final ? 0.51 : 0.32));
    let best: GoldTarget | undefined;
    for (let i = 0; i < size; i++) {
      const seen = new Set<number>();
      const order: number[] = [];
      const visit = (node: number) => {
        if (seen.has(node)) {
          return;
        }
        seen.add(node);
        for (const blocker of this.blockers[node]) {
          visit(blocker);
        }
        order.push(node);
      };
      visit(i);
      if (order.length < 2 || order.length > size - 2) {
        continue;
      }
      if (!best || Math.abs(order.length - target) < Math.abs(best.prerequisites.length + 1 - target)) {
        best = {
          index: i,
          budget: order.length + (final ? 0 : 1),
          prerequisites: order.slice(0, -1),
        };
      }
    }
    return best;
  }

  get bonus(): number {
    return this.linkPoints + (this.goldWon ? GOLD_POINTS : 0);
  }

  get goldActive(): boolean {
    return !!this.gold && !this.goldWon && this.moves < this.gold.budget;
  }

  reset(): void {
    this.breakChain();
    this.moves = this.linkPoints = this.bestChain = 0;
    this.goldWon = false;
  }

  breakChain(): void {
    this.chain = 0;
    this.released = [];
    this.lastGain = 0;
  }

  /** Called after removal, before any animation. No clock or automatic moves. */
  escape(index: number, detector: CollisionDetector): void {
    const before = this.bonus;
    const linked = this.released.includes(index);
    this.chain = linked ? this.chain + 1 : 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    if (linked) {
      this.linkPoints += 10 * Math.min(5, this.chain - 1);
    }
    if (this.goldActive && this.gold?.index === index) {
      this.goldWon = true;
    }
    this.moves++;
    this.released = this.dependents[index].filter(i => detector.isFree(i));
    this.lastGain = this.bonus - before;
  }

  get message(): string {
    const goal = this.gold;
    if (goal && this.goldActive) {
      const left = goal.budget - this.moves;
      return 'Free gold in ' + left + (left === 1 ? ' move' : ' moves') + '  ·  +150';
    }
    if (this.lastGain >= GOLD_POINTS) {
      return 'Gold collected!  +' + this.lastGain;
    }
    if (this.chain >= 2) {
      return 'Chain ×' + this.chain + '  ·  +' + this.lastGain;
    }
    if (this.released.length > 1) {
      return this.released.length + ' exits opened! Try a chain';
    }
    return '';
  }
}
