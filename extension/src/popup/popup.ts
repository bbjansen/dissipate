import { ConfigManager } from '../background/config.manager';

const manager = new ConfigManager();
const statusEl = document.getElementById('status')!;

async function init(): Promise<void> {
  const currentTier = await manager.getTier();
  selectCard(currentTier);

  document.querySelectorAll<HTMLDivElement>('.tier-card').forEach((card) => {
    card.addEventListener('click', async () => {
      const tier = parseInt(card.dataset['tier'] ?? '1', 10) as 1 | 2 | 3;
      await manager.setTier(tier);
      selectCard(tier);
      showStatus();
    });
  });
}

function selectCard(tier: number): void {
  document.querySelectorAll('.tier-card').forEach((card) => {
    card.classList.toggle('selected', card.id === `tier-${tier}`);
  });
}

function showStatus(): void {
  statusEl.style.display = 'block';
  setTimeout(() => { statusEl.style.display = 'none'; }, 1500);
}

init();
