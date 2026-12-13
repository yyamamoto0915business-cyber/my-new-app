"use client";

import { useGameBasicsCarry } from "@/components/organizer/games/GamePlayStyleSwitch";
import { GAME_BASICS_EXAMPLES, GameBasicsExamples } from "@/components/organizer/games/GameBasicsExamples";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Ticket,
  BookOpen,
  CircleHelp,
  Gift,
  PenLine,
  Trophy,
  Rocket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import type { OrganizerGameEventOption } from "@/lib/organizer/games";
import {
  QUIZ_CATEGORIES,
  QUIZ_FORMATS,
  createQuizQuestion,
  quizFormatLabel,
  quizQuestionProblem,
  sampleQuizQuestions,
  type QuizFormatId,
  type QuizQuestion,
} from "@/lib/organizer/quiz";
import { QuizTestPlay } from "@/components/organizer/games/QuizTestPlay";
import { QuizCheckpointFields, QuizFormatChips } from "@/components/organizer/games/QuizQuestionSettings";
import { GamePhonePreview } from "@/components/organizer/games/GamePhonePreview";
import { GameImageField } from "@/components/organizer/games/GameImageField";
import { RewardFields } from "@/components/organizer/games/RewardFields";
import { ClearCountCard, RewardCard, RewardList } from "@/components/organizer/games/RewardOptions";
import { type GameAudienceChoice } from "@/components/organizer/games/AudienceField";
import { type GameParticipationChoice } from "@/components/organizer/games/ParticipationField";
import {
  EMPTY_GAME_PASS_DRAFT,
  GamePassPreview,
  GamePassStep,
  type GamePlayLimitChoice,
  gamePassBody,
  gamePassDraftFromSettings,
  type GamePassDraft,
} from "@/components/organizer/games/GamePassStep";
import { gameTypeCover } from "@/components/organizer/games/GameCardSetup";
import { useGameLookEdit } from "@/components/organizer/games/useGameLookEdit";
import { GameCreateShell, type GameCreateStep } from "@/components/organizer/games/GameCreateShell";
import { GameCardSetup, gameCardItem } from "@/components/organizer/games/GameCardSetup";
import { GamePublishSuccess } from "@/components/organizer/games/GamePublishSuccess";
import { GameDraftLoading } from "@/components/organizer/games/GameDraftLoading";
import { useGameDraft } from "@/components/organizer/games/useGameDraft";
import { readGameLook } from "@/lib/organizer/game-look";
import {
  ITEM_BUILDER_CSS,
  ItemBuilderEditor,
  ItemBuilderList,
  ItemEditSheet,
  reorderByDrop,
  useWideBuilder,
} from "@/components/organizer/games/ItemBuilder";

/** PC の「左に一覧・右に編集欄」で、編集欄の中のクイズの欄を整える。 */
const QUIZ_BUILDER_CSS =
  ITEM_BUILDER_CSS +
  `
.mb__editor .org-quiz__editor { margin: 0; padding: 0; border: 0; background: none; }
.mb__editor .org-quiz__editor-done { display: none; }
`;

/** 欄ははじめ空にし、例は薄い灰色の見本として出す（前は例の文が入っていて、消してから書く手間があった） */
const EXAMPLE_NAME = "春のまち歩きクイズ";
const EXAMPLE_DESCRIPTION = "まち歩きながらクイズに挑戦して、地域の歴史やスポットの魅力を発見しよう！すべての問題に正解すると、素敵な特典がもらえます。";


/** 画面に並べる順番（参加パスは基本情報のすぐあと）。中身は STEPS の番号で持つ。 */
// 「出題形式」（1）は出さない：問題ごとに形式を選べるので、先にまとめて選ぶ手順は要らない。
const ORDER = [0, 4, 2, 3, 5];

const STEPS: GameCreateStep[] = [
  { label: "基本情報", short: "基本", icon: PenLine },
  { label: "出題形式", short: "形式", icon: CircleHelp },
  { label: "問題", short: "問題", icon: BookOpen },
  { label: "達成条件・特典", short: "特典", icon: Gift },
  { label: "参加パス", short: "参加パス", icon: Ticket },
  { label: "確認・公開", short: "公開", icon: Rocket },
];

function toIsoFromDate(date: string): string | null {
  if (!date) return null;
  const value = new Date(`${date}T00:00:00+09:00`);
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString();
}

export function OrganizerQuizCreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [eventId, setEventId] = useState("");
  /** まちの情報のカードに出す画像（空なら、対象イベントの画像 → 種類の絵）。 */
  const [cardImage, setCardImage] = useState("");
  /** 参加できる人。イベント参加者・参加パス保有者に絞るときは、対象イベントが必要。 */
  const [audience, setAudience] = useState<GameAudienceChoice>("anyone");
  const [participation, setParticipation] = useState<GameParticipationChoice>("onsite");
  // 新しく作るゲームは、登録なしで遊べる「何度でも」から始める。保存済みのゲームは読み込んだ値になる。
  const [playLimit, setPlayLimit] = useState<GamePlayLimitChoice>("repeat");
  const [passDraft, setPassDraft] = useState<GamePassDraft>(EMPTY_GAME_PASS_DRAFT);
  /** プレビューで参加パスを見ているか。参加パスの手順に来たら開く。 */
  const [passPreview, setPassPreview] = useState(false);
  const [description, setDescription] = useState("");
  useGameBasicsCarry(name, description, setName, setDescription);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [events, setEvents] = useState<OrganizerGameEventOption[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [formats, setFormats] = useState<QuizFormatId[]>(["choice"]);
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => sampleQuizQuestions());
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [clearCount, setClearCount] = useState(3);
  const { look, lookEdit, setLook } = useGameLookEdit();
  const [couponOn, setCouponOn] = useState(true);
  const [prizeOn, setPrizeOn] = useState(false);
  const [rankingOn, setRankingOn] = useState(false);
  const [couponName, setCouponName] = useState("");
  const [couponDetail, setCouponDetail] = useState("");
  const [prizeName, setPrizeName] = useState("");
  const [prizePlace, setPrizePlace] = useState("");
  const [step, setStep] = useState(ORDER[0]);
  useEffect(() => {
    setPassPreview(step === 4);
  }, [step]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const draft = useGameDraft((saved) => {
    setName(saved.name);
    setDescription(saved.description);
    setEventId(saved.eventId);
    setStartDate(saved.startDate);
    setEndDate(saved.endDate);
    setCardImage(typeof saved.settings.cardImage === "string" ? saved.settings.cardImage : "");
    const savedAudience = saved.settings.audience;
    setAudience(savedAudience === "entry" || savedAudience === "event" || savedAudience === "pass" ? savedAudience : "anyone");
    setParticipation(saved.settings.participation === "remote" ? "remote" : "onsite");
    setPlayLimit(saved.settings.playLimit === "repeat" ? "repeat" : "once");
    setPassDraft(gamePassDraftFromSettings(saved.settings.pass));
    if (saved.settings.look) setLook(readGameLook(saved.settings.look));
    const quiz = saved.settings.quiz as Record<string, unknown> | undefined;
    if (!quiz || typeof quiz !== "object") return;
    const savedFormats = Array.isArray(quiz.formats)
      ? quiz.formats.filter((id): id is QuizFormatId => QUIZ_FORMATS.some((format) => format.id === id))
      : [];
    if (savedFormats.length > 0) setFormats(savedFormats);
    if (Array.isArray(quiz.questions)) {
      setQuestions(
        quiz.questions.flatMap((raw, index) => {
          if (!raw || typeof raw !== "object") return [];
          const row = raw as Partial<QuizQuestion>;
          const format = QUIZ_FORMATS.some((item) => item.id === row.format) ? (row.format as QuizFormatId) : "choice";
          const base = createQuizQuestion(index, format);
          return [
            {
              ...base,
              ...row,
              key: base.key,
              format,
              choices: Array.isArray(row.choices) ? row.choices.map(String) : base.choices,
            },
          ];
        }),
      );
    }
    if (typeof quiz.clearCount === "number") setClearCount(quiz.clearCount);
    const rewards = (quiz.rewards ?? {}) as Record<string, unknown>;
    setCouponOn(rewards.coupon === true);
    setPrizeOn(rewards.prize === true);
    setRankingOn(rewards.ranking === true);
    setCouponName(typeof rewards.couponName === "string" ? rewards.couponName : "");
    setCouponDetail(typeof rewards.couponDetail === "string" ? rewards.couponDetail : "");
    setPrizeName(typeof rewards.prizeName === "string" ? rewards.prizeName : "");
    setPrizePlace(typeof rewards.prizePlace === "string" ? rewards.prizePlace : "");
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchWithTimeout("/api/organizer/games?events=1&games=0", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || cancelled) return;
        setEvents((json.events ?? []) as OrganizerGameEventOption[]);
      } catch {
        if (!cancelled) setEvents([]);
      } finally {
        if (!cancelled) setLoadingEvents(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const eventHint = useMemo(() => {
    if (loadingEvents) return "イベントを読み込み中です";
    if (events.length === 0) return "先にイベントを掲載すると、対象を選べます";
    return null;
  }, [loadingEvents, events.length]);

  /** PC（900px 以上）の問題の手順は「左に一覧・右に編集欄」。 */
  const wide = useWideBuilder();
  const builder = step === 2;
  const editingFound = questions.find((question) => question.key === editingKey) ?? null;
  /** PC は、選んでいなければプレビューに出ている問題（なければ1問目）を編集する。 */
  const editing = builder && wide ? (editingFound ?? questions[previewIndex] ?? questions[0] ?? null) : editingFound;



  function addQuestion() {
    const format = questions[questions.length - 1]?.format ?? formats[0] ?? "choice";
    const next = createQuizQuestion(questions.length, format);
    setQuestions((current) => [...current, next]);
    setEditingKey(next.key);
    setPreviewIndex(questions.length);
  }

  function duplicateQuestion(key: string) {
    const source = questions.find((question) => question.key === key);
    if (!source) return;
    const copy: QuizQuestion = { ...source, key: crypto.randomUUID(), choices: [...source.choices] };
    const index = questions.findIndex((question) => question.key === key);
    setQuestions((current) => {
      const next = [...current];
      next.splice(index + 1, 0, copy);
      return next;
    });
  }

  function removeQuestion(key: string) {
    setQuestions((current) => current.filter((question) => question.key !== key));
    if (editingKey === key) setEditingKey(null);
  }

  function moveQuestion(key: string, direction: -1 | 1) {
    setQuestions((current) => {
      const from = current.findIndex((question) => question.key === key);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function updateQuestion(key: string, patch: Partial<QuizQuestion>) {
    setQuestions((current) =>
      current.map((question) => (question.key === key ? { ...question, ...patch } : question))
    );
  }


  /** 1問ぶんの編集欄（形式・場所・問題文・選択肢・写真など）。スマホは一覧の中、PC は右の欄に出す。 */
  function questionFields(question: QuizQuestion) {
    return (
      <>
      <QuizFormatChips
        question={question}
        allowed={QUIZ_FORMATS.map((format) => format.id)}
        onChange={(next) => updateQuestion(question.key, next)}
      />
      <QuizCheckpointFields
        question={question}
        map
        onChange={(patch) => updateQuestion(question.key, patch)}
      />
      <label>
        問題文
        <textarea
          autoFocus={!question.prompt}
          value={question.prompt}
          onChange={(e) => updateQuestion(question.key, { prompt: e.target.value })}
          rows={2}
          placeholder="例：このまちのシンボルは何でしょう？"
        />
      </label>
      <div className="org-quiz__editor-answers">
        <span>
          {question.format === "ox" ? "正解をタップ" : "選択肢（正解の ● をタップ）"}
        </span>
        {question.format === "ox" ? (
          <div className="org-quiz__ox">
            {question.choices.map((choice, choiceIndex) => (
              <button
                key={choice}
                type="button"
                className={cn(question.correctIndex === choiceIndex && "is-on")}
                onClick={() => updateQuestion(question.key, { correctIndex: choiceIndex })}
              >
                {choiceIndex === 0 ? "○" : "×"}
              </button>
            ))}
          </div>
        ) : (
          <ul className="org-quiz__editor-choices">
            {question.choices.map((choice, choiceIndex) => (
              <li key={`${question.key}-choice-${choiceIndex}`}>
                <input
                  type="radio"
                  name={`correct-${question.key}`}
                  checked={question.correctIndex === choiceIndex}
                  onChange={() => updateQuestion(question.key, { correctIndex: choiceIndex })}
                  aria-label="正答にする"
                />
                <input
                  value={choice}
                  onChange={(e) => {
                    const next = [...question.choices];
                    next[choiceIndex] = e.target.value;
                    updateQuestion(question.key, { choices: next });
                  }}
                  placeholder={`選択肢 ${choiceIndex + 1}`}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <details className="org-quiz__more">
        <summary>写真・ヒント・カテゴリ（任意）</summary>
        <GameImageField
          label="問題の写真"
          url={question.imageUrl}
          onChange={(imageUrl) => updateQuestion(question.key, { imageUrl })}
        />
        <label>
          ヒント
          <input
            value={question.hint}
            onChange={(e) => updateQuestion(question.key, { hint: e.target.value })}
          />
        </label>
        <label>
          カテゴリ
          <select
            value={question.category}
            onChange={(e) => updateQuestion(question.key, { category: e.target.value })}
          >
            {QUIZ_CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
      </details>
      </>
    );
  }

  /** 保存で送る設定。プレビューも同じものから描く。 */
  const settingsBody = {
    // 問題で使っている形式も、出題形式に含めて残す。
    formats: QUIZ_FORMATS.map((format) => format.id).filter(
      (id) => formats.includes(id) || questions.some((question) => question.format === id),
    ),
    questions: questions.map((question) => ({
      format: question.format,
      prompt: question.prompt,
      category: question.category,
      imageUrl: question.imageUrl,
      choices: question.choices,
      correctIndex: question.correctIndex,
      hint: question.hint,
      ...(question.format === "checkin"
        ? {
            place: question.place,
            arrival: question.arrival,
            lat: question.lat,
            lng: question.lng,
            radius: question.radius,
            keyword: question.keyword,
          }
        : {}),
    })),
    clearCount,
    rewards: { coupon: couponOn, prize: prizeOn, ranking: rankingOn, couponName, couponDetail, prizeName, prizePlace },
  };

  async function save(status: "draft" | "published") {
    if (!name.trim()) {
      setError("ゲーム名を入力してください");
      return;
    }
    if (status === "published") {
      const problem = questions
        .map((question, index) => quizQuestionProblem(question, index + 1))
        .find((message) => message != null);
      if (problem) {
        setError(problem);
        setStep(2);
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      const result = await draft.saveGame(
        {
          name: name.trim(),
          type: "quiz",
          eventId: eventId || null,
          cardImage,
          audience,
          participation,
          playLimit,
          pass: gamePassBody(passDraft),
          description: description.trim(),
          startsAt: toIsoFromDate(startDate),
          endsAt: toIsoFromDate(endDate),
          quiz: settingsBody,
          look,
        },
        status,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (status === "published") {
        setPublished(true);
        return;
      }
      router.push(`/organizer/games/${result.id}`);
    } finally {
      setSaving(false);
    }
  }

  if (draft.loading || draft.loadError) return <GameDraftLoading error={draft.loadError} />;

  if (published) {
    return (
      <div className="org-quiz">
        <GamePublishSuccess
          typeLabel="クイズラリー"
          card={gameCardItem({
            type: "quiz",
            typeLabel: "クイズラリー",
            name,
            startDate: startDate,
            event: events.find((item) => item.id === eventId) ?? null,
            cardImage,
          })}
        />
      </div>
    );
  }

  return (
    <GameCreateShell
      title="クイズラリー作成"
      steps={ORDER.map((index) => STEPS[index])}
      step={ORDER.indexOf(step)}
      onStep={(next) => {
        setStep(ORDER[next] ?? 0);
      }}
      saving={saving}
      error={error}
      onTry={() => setTesting(true)}
      onDraft={() => void save("draft")}
      onPublish={() => void save("published")}
      preview={
        <GamePhonePreview
            kind="quiz"
            typeLabel="クイズラリー"
            name={name}
            description={description}
            settings={settingsBody}
            focus={previewIndex}
            edit={{
              onName: setName,
              onDescription: setDescription,
              quiz: {
                questions,
                index: previewIndex,
                onIndex: (index) => {
                  setPreviewIndex(index);
                  // PC はスマホの画面で問題を変えたら、左の一覧と右の欄もその問題にする。
                  if (builder && wide) setEditingKey(questions[index]?.key ?? null);
                },
                onChange: updateQuestion,
                onAdd: addQuestion,
                onDuplicate: duplicateQuestion,
                onRemove: removeQuestion,
                onMove: moveQuestion,
                needed: Math.min(clearCount, Math.max(questions.length, 1)),
                formats,
              },
            }}
            look={lookEdit}
            stepView={step === 0 || step === 4 ? "start" : step === 3 ? "clear" : "play"}
            pass={{
              active: passPreview,
              onChange: setPassPreview,
              node: (
                <GamePassPreview
                image={cardImage}
                fallbackImage={gameTypeCover("quiz")}
                name={name}
                typeLabel="クイズラリー"
                startAt={startDate ? `${startDate}T00:00:00+09:00` : null}
                  endAt={endDate ? `${endDate}T23:59:00+09:00` : null}
                participation={participation}
                entry={audience === "entry"}
                note={passDraft.note}
              />
              ),
            }}
          />
      }
    >
      {step === 0 ? (
          <section className="org-quiz__card" aria-labelledby="quiz-basic">
            <h2 id="quiz-basic">基本情報</h2>
            <div className="org-quiz__grid">
              <label className="org-quiz__field org-quiz__field--wide">
                <span>
                  ゲーム名 <em>必須</em>
                </span>
                <input
                  placeholder={`例：${EXAMPLE_NAME}`} value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                />
                <small>{name.length}/80</small>
              </label>
              <GameBasicsExamples
                examples={GAME_BASICS_EXAMPLES.quiz}
                hasInput={Boolean(name.trim() || description.trim())}
                onPick={(example) => {
                  setName(example.name);
                  setDescription(example.description);
                }}
              />
              <label className="org-quiz__field">
                <span>対象イベント</span>
                <select value={eventId} onChange={(e) => setEventId(e.target.value)} disabled={loadingEvents}>
                  <option value="">あとで選ぶ</option>
                  {events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                      {event.date ? `（${event.date}）` : ""}
                    </option>
                  ))}
                </select>
                {eventHint ? <small>{eventHint}</small> : null}
              </label>
              <label className="org-quiz__field">
                <span>開始日</span>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              <label className="org-quiz__field">
                <span>終了日</span>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </label>
              <label className="org-quiz__field org-quiz__field--wide">
                <span>説明文</span>
                <textarea
                  placeholder={`例：${EXAMPLE_DESCRIPTION}`} value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={200}
                  rows={3}
                />
                <small>{description.length}/200</small>
              </label>
            </div>
          </section>
      ) : null}
      {builder ? (
        <section className="org-quiz__card mb" aria-labelledby="quiz-list">
          <style>{QUIZ_BUILDER_CSS}</style>
          <div className="mb__head">
            <h2 id="quiz-list">
              問題<small>{questions.length}問</small>
            </h2>
            <p>
              {wide
                ? "左で選んで、右で中身を書きます。行をつまんで動かすと順番が変わります。"
                : "押すと、その問題を書けます。"}
            </p>
          </div>
          {questions.length === 0 ? (
            <div className="org-quiz__empty">
              <p>まだ問題がありません。まちの魅力が伝わるクイズを追加しましょう。</p>
              <button type="button" className="mb__sample" onClick={() => setQuestions(sampleQuizQuestions())}>
                見本の問題を入れて始める
              </button>
              <button type="button" className="mb__sample" style={{ marginLeft: "0.4rem" }} onClick={addQuestion}>
                1問目を作る
              </button>
            </div>
          ) : (
            <div className={wide ? "mb__split" : undefined}>
              <ItemBuilderList
                label="問題"
                selectedKey={wide ? (editing?.key ?? null) : null}
                rows={questions.map((question, index) => ({
                  key: question.key,
                  lead: question.imageUrl ? (
                    <span className="mb__thumb">
                      <Image src={question.imageUrl} alt="" width={96} height={72} unoptimized />
                    </span>
                  ) : null,
                  title: question.prompt,
                  emptyTitle: "問題文を入れてください",
                  sub: `${quizFormatLabel(question.format)}・正解 ${question.choices[question.correctIndex] || "未設定"}`,
                  todo: quizQuestionProblem(question, index + 1) ? "未入力あり" : null,
                }))}
                onSelect={(key) => {
                  setEditingKey(key);
                  setPreviewIndex(Math.max(0, questions.findIndex((question) => question.key === key)));
                }}
                onReorder={(from, to) => {
                  const next = reorderByDrop(questions, (question) => question.key, from, to);
                  setQuestions(next);
                  // 並べかえても、プレビューは選んでいる問題のまま。
                  const at = next.findIndex((question) => question.key === (editing?.key ?? ""));
                  if (at >= 0) setPreviewIndex(at);
                }}
                onDuplicate={duplicateQuestion}
                onRemove={(key) => {
                  const at = questions.findIndex((question) => question.key === key);
                  removeQuestion(key);
                  setPreviewIndex(Math.max(0, Math.min(at, questions.length - 2)));
                }}
                add={{ label: "問題を足す", onClick: addQuestion }}
              />
              {wide && editing ? (
                <ItemBuilderEditor
                  number={questions.findIndex((question) => question.key === editing.key) + 1}
                  title="問題の中身"
                  badge={{ text: "プレビューに表示中", on: true }}
                  tip="問題文と選択肢は、右のスマホの画面の文字を押して、そのまま書きかえることもできます。"
                >
                  <div key={editing.key} className="org-quiz__editor">{questionFields(editing)}</div>
                </ItemBuilderEditor>
              ) : null}
            </div>
          )}
          {!wide && editing ? (
            <ItemEditSheet
              label="問題"
              index={questions.findIndex((question) => question.key === editing.key)}
              total={questions.length}
              onIndex={(index) => {
                const next = questions[index];
                if (!next) return;
                setEditingKey(next.key);
                setPreviewIndex(index);
              }}
              onClose={() => setEditingKey(null)}
              onMove={(delta) => moveQuestion(editing.key, delta)}
              onDuplicate={() => duplicateQuestion(editing.key)}
              onRemove={() => removeQuestion(editing.key)}
            >
              <div key={editing.key} className="org-quiz__editor">{questionFields(editing)}</div>
            </ItemEditSheet>
          ) : null}
        </section>
      ) : null}
      {step === 3 ? (
          <section className="org-quiz__card" aria-labelledby="quiz-rewards">
            <h2 id="quiz-rewards">達成条件・特典</h2>
            <p>クリア条件と、参加者への特典を設定します。</p>
            <RewardList>
              <ClearCountCard
                icon={Trophy}
                title={`${Math.min(clearCount, Math.max(questions.length, 1))}問以上正解でクリア`}
                desc="問題の数までの中から選べます"
                value={Math.min(clearCount, Math.max(questions.length, 1))}
                max={questions.length}
                unit="問以上"
                onChange={setClearCount}
              />
              <RewardCard
                icon={Gift}
                title="クリア特典（割引など）"
                desc="クリアした人に、1人ずつ違うコードのクリア特典（割引など）を出します"
                on={couponOn}
                onChange={setCouponOn}
              >
                <RewardFields
                  fields={[
                    { label: "特典の名前", value: couponName, onChange: setCouponName, max: 40, placeholder: "例：コーヒー1杯無料" },
                    { label: "内容・使い方", value: couponDetail, onChange: setCouponDetail, max: 80, placeholder: "例：参加店でお会計のときに見せてください" },
                  ]}
                  note="使ったかどうかは、ゲームの管理画面で記録できます。"
                />
              </RewardCard>
              <RewardCard
                icon={Gift}
                title="景品引換"
                desc="クリアした人が、現地で景品と引き換えられます"
                on={prizeOn}
                onChange={setPrizeOn}
              >
                <RewardFields
                  fields={[
                    { label: "景品の名前", value: prizeName, onChange: setPrizeName, max: 40, placeholder: "例：オリジナル手ぬぐい" },
                    { label: "受け取り場所", value: prizePlace, onChange: setPrizePlace, max: 60, placeholder: "例：駅前の観光案内所" },
                  ]}
                  note="引き換えコードを出します。渡したら、管理画面で引き換え済みにできます。"
                />
              </RewardCard>
              <RewardCard
                icon={Trophy}
                title="ランキング表示"
                desc="正解数の多い順に順位を出します（同じ数なら、早くクリアした人が上）"
                on={rankingOn}
                onChange={setRankingOn}
              />
            </RewardList>
          </section>
      ) : null}
      {step === 5 ? (
          <section className="org-quiz__card" aria-labelledby="quiz-publish">
            <h2 id="quiz-publish">確認・公開</h2>
            <p>まちの情報に出るカードを確かめて、下の「公開する」で公開します。</p>
            <GameCardSetup
              type="quiz"
              typeLabel="クイズラリー"
              name={name}
              startDate={startDate}
              event={events.find((item) => item.id === eventId) ?? null}
              cardImage={cardImage}
              onCardImage={setCardImage}
            />
          </section>
      ) : null}
      {testing ? (
        <QuizTestPlay
          name={name}
          description={description}
          questions={questions}
          clearCount={clearCount}
          rewards={{ coupon: couponOn, prize: prizeOn, ranking: rankingOn }}
          onClose={() => setTesting(false)}
        />
      ) : null}
      {step === 4 ? (
        <section className="org-quiz__card" aria-labelledby="quiz-pass">
          <h2 id="quiz-pass">参加パス</h2>
          <GamePassStep
            audience={audience}
            onAudience={setAudience}
            eventChosen={Boolean(eventId)}
            participation={participation}
            onParticipation={setParticipation}
            playLimit={playLimit}
            onPlayLimit={setPlayLimit}
            pass={passDraft}
            onPass={setPassDraft}
            image={cardImage}
            onImage={setCardImage}
            gameId={draft.editId}
          />
        </section>
      ) : null}
    </GameCreateShell>
  );
}

