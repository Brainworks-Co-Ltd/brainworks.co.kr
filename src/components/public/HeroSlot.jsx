import { useEffect, useState, useSyncExternalStore } from "react";
import { IBM_Plex_Mono } from "next/font/google";

/*
 * 슬롯 단어에만 짧은 슬랩 세리프가 있는 고정폭 영문 글꼴을 입혀 입력되는 글자로 읽히게 한다.
 * 슬롯이 전부 영문 솔루션 이름이라 라틴 글리프만 받는다.
 */
const slotFont = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["600"],
  display: "swap",
});

/*
 * 네 단계를 명시적으로 도는 타이핑 루프. 60ms 인터벌로 경과 시간을 누적하던
 * 예전 방식은 히어로를 1~2초만 보고 스크롤하는 방문자에게 사실상 정지 화면으로
 * 보였다. chainSetTimeout으로 단계마다 다음 지연을 스스로 예약해 타이핑,
 * 정지, 지움, 쉼이 눈에 보이는 리듬으로 이어지게 한다.
 */
const TYPE_MS = 110;
const HOLD_MS = 1500;
const ERASE_MS = 55;
const PAUSE_MS = 400;
const REDUCED_MS = 3000;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useHeroTyping(slots) {
  // 하이드레이션 때는 서버와 같은 false로 그리고 바로 뒤 실제 값으로 바꾼다. 처음부터
  // 실제 값을 쓰면 동작 줄이기 방문자에게 서버 HTML과 어긋나 화면을 통째로 다시 그린다.
  const reduced = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
  const [paused, setPaused] = useState(
    () => typeof document !== "undefined" && document.hidden,
  );
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [phase, setPhase] = useState("typing");

  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (paused || slots.length < 2) return undefined;
    const word = slots[index] ?? "";

    if (reduced) {
      const timer = setTimeout(() => {
        setIndex((i) => (i + 1) % slots.length);
      }, REDUCED_MS);
      return () => clearTimeout(timer);
    }

    let delay;
    let step;
    if (phase === "typing") {
      if (typed.length < word.length) {
        delay = TYPE_MS;
        step = () => setTyped(word.slice(0, typed.length + 1));
      } else {
        delay = 0;
        step = () => setPhase("holding");
      }
    } else if (phase === "holding") {
      delay = HOLD_MS;
      step = () => setPhase("deleting");
    } else if (phase === "deleting") {
      if (typed.length > 0) {
        delay = ERASE_MS;
        step = () => setTyped(word.slice(0, typed.length - 1));
      } else {
        delay = 0;
        step = () => setPhase("pausing");
      }
    } else {
      delay = PAUSE_MS;
      step = () => {
        setIndex((i) => (i + 1) % slots.length);
        setPhase("typing");
      };
    }

    const timer = setTimeout(step, delay);
    return () => clearTimeout(timer);
  }, [phase, typed, index, paused, reduced, slots]);

  let display = typed;
  if (slots.length < 2) display = slots[0] ?? "";
  else if (reduced) display = slots[index] ?? "";

  return { typed: display, showCaret: !reduced && slots.length >= 2 };
}

/*
 * 질문 문자열의 줄바꿈 문자는 데스크톱에서만 줄을 나눈다. 모바일은 폭이
 * 좁아 슬롯과 조사 바로 뒤에서 한 번 끊고 나머지는 이어서 흐르게 둔다.
 *
 * 슬롯 칸은 가장 긴 이름만큼 폭을 잡고 글자를 칸 가운데에 찍는다.
 * 조사와 뒤 문장("를 도입하면")은 칸 바깥에 늘 남아 있으므로, 단어가
 * 지워져 비어도 문장이 깨지지 않고 글자 수가 변해도 제자리에서 움직이지
 * 않는다. 단어는 빈칸 가운데에서 양쪽으로 자라난다.
 */
/** @param {{ slots: string[], question?: string, as?: "h1" | "h2" | "h3" }} props */
export default function HeroSlot({ slots, question = undefined, as = "h2" }) {
  const { typed, showCaret } = useHeroTyping(slots);
  const Heading = as;
  const longest = slots.reduce((a, b) => (b.length > a.length ? b : a), "");
  const lines = (
    question || "{slot}의 일은 AI로 어떻게 달라질 수 있을까요?"
  ).split("\n");

  return (
    // 언어가 바뀌면 질문 앞뒤 글자 노드가 생기거나 없어진다. 번역기가 그 노드를 바꿔 끼운
    // 뒤라면 하나씩 지우다 같은 오류가 나므로, 질문이 바뀌면 제목을 통째로 갈아 끼운다.
    <Heading
      key={question}
      className="text-[28px] font-semibold leading-[1.35] text-ink lg:text-[45px] lg:leading-[1.3]"
    >
      {lines.map((line, index) => {
        const lineBreak =
          index > 0 ? (
            <>
              <br className="hidden lg:inline" />{" "}
            </>
          ) : null;
        if (!line.includes("{slot}")) {
          return (
            <span key={index}>
              {lineBreak}
              {line}
            </span>
          );
        }
        const [before, after = ""] = line.split("{slot}");
        const attached = after.match(/^\S*/)[0];
        const rest = after.slice(attached.length);
        return (
          <span key={index}>
            {lineBreak}
            {before}
            <span className="whitespace-nowrap">
              {/* 브라우저 번역이 이 칸의 글자 노드를 <font>로 바꿔 끼우면, 단어를 다 지우는
                  순간 React가 원래 노드를 못 찾아 페이지 전체가 오류 화면이 된다.
                  슬롯은 영문 제품 이름이라 번역에서 뺀다.
                  데스크톱에서 칸 줄 높이를 글자 크기로 줄이는 건, 고정폭 글꼴의 칸이 제목 줄보다 위아래로
                  삐져나와 첫 줄을 키우지 않게 하려는 것이다. 삐져나오는 정도가 Pretendard 도착 전후로 달라
                  제목이 119px에서 118px로 줄고, 그때 아래 영상이 1px 올라가면 크롬이 뒤에 그려진 영상을
                  더 큰 LCP로 다시 센다. 밑줄은 줄어든 칸 바닥만큼(0.15em) 더 내려 같은 자리에 둔다. */}
              <span
                translate="no"
                className={`${slotFont.className} notranslate relative inline-block text-[23px] font-semibold text-ink lg:text-[45px] lg:leading-none`}
              >
                <span aria-hidden="true" className="invisible">
                  {longest}
                  {/* 가장 긴 이름이 다 찍혔을 때 커서가 칸 밖 조사에 닿지 않게 폭을 더한다. */}
                  {showCaret && <span className="bw-hero-caret" />}
                </span>
                <span className="bw-hero-live absolute inset-0 whitespace-nowrap text-center">
                  {typed}
                  {showCaret && (
                    <span aria-hidden="true" className="bw-hero-caret" />
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-[-0.12em] h-[3px] bg-[var(--color-accent-strong)] lg:bottom-[-0.27em]"
                />
              </span>
              {attached}
            </span>
            <br className="lg:hidden" />
            {rest}
          </span>
        );
      })}
    </Heading>
  );
}
