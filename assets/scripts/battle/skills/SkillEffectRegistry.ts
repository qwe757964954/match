import heroesJson from '../../../resources/configs/heroes.json';
import skillsJson from '../../../resources/configs/skills.json';

export interface SkillDefinition {
  id: string;
  heroId: string;
  name: string;
  target: 'board' | 'boss';
  effectType: string;
  params: Record<string, unknown>;
}

export interface SkillEffectContext {
  board?: unknown;
  bossHpPercent?: number;
}

export interface SkillEffectResult {
  applied: boolean;
  notes: string[];
}

export type SkillEffectHandler = (
  skill: SkillDefinition,
  ctx: SkillEffectContext,
) => SkillEffectResult;

const handlers: Record<string, SkillEffectHandler> = {
  burnRow: (skill) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 清除一行`],
  }),
  clearElement: (skill, ctx) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 清除元素块`, JSON.stringify(ctx.board ?? {})],
  }),
  breakObstacle: (skill) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 障碍`, JSON.stringify(skill.params)],
  }),
  freezeColumn: (skill) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 冰冻列`],
  }),
  shuffleArea: (skill) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 洗牌区域`],
  }),
  pullColumn: (skill) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 列引力`],
  }),
  clearDebuff: (skill) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 净化`],
  }),
  directDamage: (skill, ctx) => ({
    applied: true,
    notes: [`[stub] ${skill.name} → 对 Boss 造成 ${String(skill.params.percentHp)}% 伤害`, `bossHp=${ctx.bossHpPercent ?? '?'}`],
  }),
};

export class SkillEffectRegistry {
  static listSkills(): SkillDefinition[] {
    return skillsJson.skills as SkillDefinition[];
  }

  static getSkill(skillId: string): SkillDefinition | undefined {
    return SkillEffectRegistry.listSkills().find((s) => s.id === skillId);
  }

  static getHeroSkill(heroId: string): SkillDefinition | undefined {
    const hero = heroesJson.heroes.find((h) => h.id === heroId);
    if (!hero) {
      return undefined;
    }
    return SkillEffectRegistry.getSkill(hero.skillId);
  }

  static execute(skillId: string, ctx: SkillEffectContext = {}): SkillEffectResult {
    const skill = SkillEffectRegistry.getSkill(skillId);
    if (!skill) {
      return { applied: false, notes: [`unknown skill ${skillId}`] };
    }
    const handler = handlers[skill.effectType];
    if (!handler) {
      return { applied: false, notes: [`no handler for ${skill.effectType}`] };
    }
    return handler(skill, ctx);
  }
}
