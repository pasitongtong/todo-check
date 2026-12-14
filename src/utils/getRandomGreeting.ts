const recentGreetings: Set<number> = new Set();
export const maxRecentGreetings = 8; // Number of recent greetings to track

const hoursLeft = 24 - new Date().getHours();

const greetingsText: string[] = [
  "오늘 하루도 알차게 보내봐요! **1f680**",
  "할 일을 해치우고 오늘을 정복해봐요!",
  "생산성의 힘을 느껴봐요!",
  "목표를 세우고, 해내고, 또 반복해요.",
  "오늘은 새롭게 해낼 수 있는 기회예요!",
  "모든 순간을 소중하게 써봐요.",
  "정리하는 만큼 한발 앞서가요.",
  "오늘 하루의 주인공이 되어봐요!",
  "한 번에 하나씩, 충분히 할 수 있어요!",
  "꾸준함이 성공의 열쇠예요. **1f511**",
  "계획을 성과로 바꿔봐요!",
  "작게 시작해서 크게 이뤄봐요.",
  "효율적으로, 알차게 해봐요.",
  "오늘의 에너지를 마음껏 써봐요!",
  "이제 하나씩 이뤄볼 시간이에요!",
  "할 일을 체크할 시간이에요! **2705**",
  "계획과 함께 하루를 시작해봐요! **1f5d3-fe0f**",
  "집중해서 차근차근 해봐요.",
  "숨은 능력을 깨워봐요. **1f513**",
  "할 일 목록을 다 한 일 목록으로 바꿔봐요! **1f4dd**",
  `즐거운 ${new Date().toLocaleDateString("ko-KR", {
    weekday: "long",
  })} 보내세요!`,
  `${new Date().toLocaleDateString("ko-KR", {
    month: "long",
  })}이에요! 힘차게 해봐요!`,
  hoursLeft > 4
    ? `오늘이 ${hoursLeft}시간 남았어요. 알차게 써봐요!`
    : `오늘이 ${hoursLeft}시간밖에 안 남았어요`,
];

/**
 * Returns a random greeting message to inspire productivity.
 * @returns {string} A random greeting message with optional emoji code.
 */
export const getRandomGreeting = (): string => {
  // Function to get a new greeting that hasn't been used recently
  const getUniqueGreeting = (): string => {
    let randomIndex: number;
    do {
      randomIndex = Math.floor(Math.random() * greetingsText.length);
    } while (recentGreetings.has(randomIndex));

    // Update recent greetings
    recentGreetings.add(randomIndex);
    if (recentGreetings.size > maxRecentGreetings) {
      const firstEntry = Array.from(recentGreetings).shift();
      if (firstEntry !== undefined) {
        recentGreetings.delete(firstEntry);
      }
    }

    return greetingsText[randomIndex];
  };

  return getUniqueGreeting();
};
