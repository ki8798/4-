import React, { useState, useRef, useEffect, useCallback } from "react";
import { Camera, Upload, Type, X, Check, RotateCcw, ChevronRight, ScanLine } from "lucide-react";

/* ------------------------------------------------------------------
   デザイントークン
   紙×赤ペン×蛍光マーカーの「採点された答案用紙」の世界観。
   ------------------------------------------------------------------ */
const COLOR = {
  paper: "#F7F4EC",
  paperLine: "#E4DFCF",
  ink: "#232A44",
  inkSoft: "#4A5170",
  muted: "#8A8C95",
  highlighter: "#FFD53D",
  highlighterSoft: "#FFF1B8",
  pen: "#D64545",
  penSoft: "#F6D9D3",
  cardWhite: "#FFFFFF",
  correct: "#2F8F5B",
  correctSoft: "#DCEFE1",
};

const FONT_IMPORT_URL =
  "https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&family=IBM+Plex+Sans+JP:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500&display=swap";

const QUESTION_COUNT_MIN = 3;
const QUESTION_COUNT_MAX = 8;

const SAMPLE_TEXT =
  "光合成は、植物が光エネルギーを使って二酸化炭素と水からグルコースと酸素を作り出す反応である。この反応は葉緑体のチラコイド膜とストロマで行われる。チラコイド膜では光化学反応が起こり、水が分解されて酸素が発生する。ストロマではカルビン回路が働き、二酸化炭素が固定されてグルコースが合成される。";

/* ------------------------------------------------------------------
   Anthropic API 呼び出し
   ------------------------------------------------------------------ */
async function generateQuizFromContent({ images, text }) {
  const multiPageNote =
    images && images.length > 1
      ? `\n- 資料は${images.length}枚の画像に分かれています。すべてのページの内容を合わせて理解した上で問題を作成すること`
      : "";

  const instruction = `あなたは学習資料から確認テストを作る専門家です。与えられた資料の内容を読み取り、内容の理解度を確認するための4択問題を作成してください。

問題数の決め方:
- 資料に含まれる独立した重要ポイント(用語・概念・事実など)の数に応じて、${QUESTION_COUNT_MIN}〜${QUESTION_COUNT_MAX}問の範囲で適切な数を自分で判断すること
- 情報量が少ない資料では少なめ(${QUESTION_COUNT_MIN}問程度)、情報量が多い資料では多め(最大${QUESTION_COUNT_MAX}問)にすること
- 内容を無理に水増しして問題を増やさないこと。資料にない情報を問題にしないこと

条件:
- 日本語で作成すること
- 各問題は資料の重要なポイントを問うこと
- 選択肢は4つ、正解は1つ
- explanationは20〜40文字程度で簡潔に${multiPageNote}
- 次のJSON配列のみを出力すること。前置き、後書き、コードブロック記号(\`\`\`)は一切含めないこと

出力形式:
[{"question":"...","options":["...","...","...","..."],"correctIndex":0,"explanation":"..."}]`;

  const contentBlocks = [];
  if (images && images.length > 0) {
    images.forEach((img) => {
      contentBlocks.push({
        type: "image",
        source: { type: "base64", media_type: img.mediaType || "image/jpeg", data: img.base64 },
      });
    });
    contentBlocks.push({ type: "text", text: instruction });
  } else {
    contentBlocks.push({
      type: "text",
      text: `資料の内容:\n"""\n${text}\n"""\n\n${instruction}`,
    });
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 2000,
      messages: [{ role: "user", content: contentBlocks }],
    }),
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();
  const textBlock = (data.content || []).find((b) => b.type === "text");
  if (!textBlock) throw new Error("応答にテキストが含まれていません");

  const cleaned = textBlock.text.replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("問題の形式が不正です");
  return parsed;
}

/* ------------------------------------------------------------------
   小さな部品
   ------------------------------------------------------------------ */
function PhoneChrome({ children }) {
  return (
    <div
      style={{
        width: "100%",
        maxWidth: 400,
        margin: "0 auto",
        background: "#111319",
        borderRadius: 44,
        padding: 12,
        boxShadow: "0 30px 60px -20px rgba(20,20,30,0.45)",
      }}
    >
      <div
        style={{
          background: COLOR.paper,
          borderRadius: 32,
          overflow: "hidden",
          minHeight: 700,
          display: "flex",
          flexDirection: "column",
          position: "relative",
        }}
      >
        {/* status bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "14px 26px 6px",
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 12,
            color: COLOR.ink,
            opacity: 0.6,
          }}
        >
          <span>9:41</span>
          <span style={{ display: "flex", gap: 4 }}>
            <span>•••</span>
          </span>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function AppHeader({ title, subtitle }) {
  return (
    <div style={{ padding: "6px 24px 18px", borderBottom: `1px dashed ${COLOR.paperLine}` }}>
      <div
        style={{
          fontFamily: "'Kalam', cursive",
          fontWeight: 700,
          fontSize: 26,
          color: COLOR.ink,
          lineHeight: 1.15,
        }}
      >
        {title}
      </div>
      {subtitle && (
        <div
          style={{
            fontFamily: "'IBM Plex Sans JP', sans-serif",
            fontSize: 12.5,
            color: COLOR.muted,
            marginTop: 4,
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
}

function PrimaryButton({ children, onClick, icon, disabled, style }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        width: "100%",
        padding: "14px 20px",
        borderRadius: 14,
        border: "none",
        background: disabled ? "#C9CCD6" : COLOR.ink,
        color: "#FFFFFF",
        fontFamily: "'IBM Plex Sans JP', sans-serif",
        fontWeight: 600,
        fontSize: 15,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "transform 0.15s ease, opacity 0.15s ease",
        ...style,
      }}
      onMouseDown={(e) => !disabled && (e.currentTarget.style.transform = "scale(0.98)")}
      onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
    >
      {icon}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------
   ホーム画面(スキャン/入力)
   ------------------------------------------------------------------ */
const MAX_IMAGES = 8;

function HomeScreen({ onStart }) {
  const [mode, setMode] = useState("photo"); // photo | text
  const [images, setImages] = useState([]); // [{id, base64, mediaType, previewUrl}]
  const [pastedText, setPastedText] = useState("");
  const fileInputRef = useRef(null);

  const handleFiles = (fileList) => {
    const files = Array.from(fileList || []).slice(0, MAX_IMAGES - images.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        setImages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random()}`,
            base64: result.split(",")[1],
            mediaType: file.type || "image/jpeg",
            previewUrl: result,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (id) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const canSubmit =
    (mode === "photo" && images.length > 0) || (mode === "text" && pastedText.trim().length > 10);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <AppHeader title="ScanQuiz" subtitle="資料をスキャンするだけで、4択問題ができます" />

      <div style={{ display: "flex", gap: 8, padding: "16px 24px 0" }}>
        {[
          { key: "photo", label: "写真でスキャン", icon: <Camera size={15} /> },
          { key: "text", label: "テキストで試す", icon: <Type size={15} /> },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setMode(t.key)}
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              padding: "9px 8px",
              borderRadius: 10,
              border: `1.5px solid ${mode === t.key ? COLOR.ink : COLOR.paperLine}`,
              background: mode === t.key ? COLOR.ink : "transparent",
              color: mode === t.key ? "#fff" : COLOR.inkSoft,
              fontFamily: "'IBM Plex Sans JP', sans-serif",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, padding: "18px 24px 24px", display: "flex", flexDirection: "column", minHeight: 0 }}>
        {mode === "photo" ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
            {images.length === 0 ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  flex: 1,
                  borderRadius: 18,
                  border: `2px dashed #C7C2AF`,
                  background: "rgba(255,255,255,0.5)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "column",
                  gap: 10,
                  cursor: "pointer",
                  minHeight: 230,
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 999,
                    background: COLOR.highlighterSoft,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Camera size={24} color={COLOR.ink} />
                </div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Sans JP', sans-serif",
                    fontSize: 13,
                    color: COLOR.muted,
                    textAlign: "center",
                    padding: "0 30px",
                  }}
                >
                  教科書、ノート、プリントなどをタップして撮影・アップロード
                  <br />
                  (複数ページまとめてOK)
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, overflowY: "auto" }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: 8,
                  }}
                >
                  {images.map((img, i) => (
                    <div
                      key={img.id}
                      style={{
                        position: "relative",
                        borderRadius: 10,
                        overflow: "hidden",
                        aspectRatio: "1",
                        border: `1px solid ${COLOR.paperLine}`,
                      }}
                    >
                      <img
                        src={img.previewUrl}
                        alt={`資料ページ${i + 1}`}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          bottom: 4,
                          left: 4,
                          background: "rgba(35,42,68,0.75)",
                          color: "#fff",
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: 9,
                          padding: "1px 5px",
                          borderRadius: 4,
                        }}
                      >
                        {i + 1}
                      </div>
                      <button
                        onClick={() => removeImage(img.id)}
                        style={{
                          position: "absolute",
                          top: 4,
                          right: 4,
                          width: 20,
                          height: 20,
                          borderRadius: 999,
                          border: "none",
                          background: "rgba(35,42,68,0.75)",
                          color: "#fff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                  {images.length < MAX_IMAGES && (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        aspectRatio: "1",
                        borderRadius: 10,
                        border: `1.5px dashed #C7C2AF`,
                        background: "rgba(255,255,255,0.5)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        color: COLOR.inkSoft,
                      }}
                    >
                      <Camera size={18} />
                    </button>
                  )}
                </div>
                <div
                  style={{
                    marginTop: 8,
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 10.5,
                    color: COLOR.muted,
                  }}
                >
                  {images.length}枚の資料(最大{MAX_IMAGES}枚)
                </div>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              style={{ display: "none" }}
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="資料の本文をここに貼り付けてください..."
              style={{
                flex: 1,
                resize: "none",
                border: `1.5px solid ${COLOR.paperLine}`,
                borderRadius: 14,
                padding: 14,
                background: COLOR.cardWhite,
                fontFamily: "'IBM Plex Sans JP', sans-serif",
                fontSize: 13.5,
                color: COLOR.ink,
                lineHeight: 1.6,
                outline: "none",
              }}
            />
            <button
              onClick={() => setPastedText(SAMPLE_TEXT)}
              style={{
                marginTop: 8,
                alignSelf: "flex-start",
                background: "none",
                border: "none",
                color: COLOR.pen,
                fontFamily: "'IBM Plex Sans JP', sans-serif",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              サンプル文章を試す(光合成)
            </button>
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <PrimaryButton
            icon={<ScanLine size={17} />}
            disabled={!canSubmit}
            onClick={() =>
              onStart(
                mode === "photo"
                  ? { images }
                  : { text: pastedText.trim() }
              )
            }
          >
            スキャンして問題を作る
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------
   スキャン中画面(シグネチャー演出:蛍光ペンが資料をなぞる)
   ------------------------------------------------------------------ */
function ScanningScreen({ source, error, onRetry }) {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 28px",
        gap: 18,
      }}
    >
      <style>{`
        @keyframes scanSweep {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(480%); }
        }
        @keyframes scanPulse {
          0%, 100% { opacity: 0.5; }
          50% { opacity: 1; }
        }
      `}</style>
      {!error ? (
        <>
          <div
            style={{
              width: 180,
              height: 130,
              borderRadius: 12,
              background: source?.images?.[0]
                ? `url(data:${source.images[0].mediaType};base64,${source.images[0].base64})`
                : COLOR.cardWhite,
              backgroundSize: "cover",
              backgroundPosition: "center",
              position: "relative",
              overflow: "hidden",
              border: `1px solid ${COLOR.paperLine}`,
              boxShadow: "0 8px 20px -8px rgba(35,42,68,0.25)",
            }}
          >
            {!source?.images?.[0] && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 10,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 9,
                  color: COLOR.muted,
                  lineHeight: 1.5,
                  overflow: "hidden",
                }}
              >
                {source?.text?.slice(0, 160)}
              </div>
            )}
            {source?.images?.length > 1 && (
              <div
                style={{
                  position: "absolute",
                  bottom: 6,
                  right: 6,
                  background: "rgba(35,42,68,0.75)",
                  color: "#fff",
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 10,
                  padding: "2px 7px",
                  borderRadius: 999,
                }}
              >
                {source.images.length}枚
              </div>
            )}
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                height: 3,
                background: COLOR.highlighter,
                boxShadow: `0 0 12px 3px ${COLOR.highlighter}`,
                animation: "scanSweep 1.6s ease-in-out infinite",
              }}
            />
          </div>
          <div
            style={{
              fontFamily: "'Kalam', cursive",
              fontWeight: 700,
              fontSize: 19,
              color: COLOR.ink,
              animation: "scanPulse 1.6s ease-in-out infinite",
            }}
          >
            資料を読み取っています...
          </div>
          <div
            style={{
              fontFamily: "'IBM Plex Sans JP', sans-serif",
              fontSize: 12.5,
              color: COLOR.muted,
              textAlign: "center",
            }}
          >
            AIが重要なポイントを見つけて
            <br />
            4択問題を作成中です
          </div>
        </>
      ) : (
        <>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 999,
              background: COLOR.penSoft,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={24} color={COLOR.pen} />
          </div>
          <div style={{ fontFamily: "'Kalam', cursive", fontWeight: 700, fontSize: 19, color: COLOR.ink }}>
            うまく読み取れませんでした
          </div>
          <div
            style={{
              fontFamily: "'IBM Plex Sans JP', sans-serif",
              fontSize: 12.5,
              color: COLOR.muted,
              textAlign: "center",
            }}
          >
            {error}
          </div>
          <PrimaryButton onClick={onRetry} icon={<RotateCcw size={16} />} style={{ marginTop: 4 }}>
            もう一度試す
          </PrimaryButton>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   クイズ画面
   ------------------------------------------------------------------ */
function QuizScreen({ questions, onFinish }) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [record, setRecord] = useState([]);

  const q = questions[index];
  const letters = ["A", "B", "C", "D"];

  const handleSelect = (i) => {
    if (selected !== null) return;
    setSelected(i);
  };

  const handleNext = () => {
    const newRecord = [...record, { ...q, chosen: selected, isCorrect: selected === q.correctIndex }];
    setRecord(newRecord);
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setSelected(null);
    } else {
      onFinish(newRecord);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div style={{ padding: "10px 24px 0" }}>
        <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
          {questions.map((_, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 3,
                background: i < index ? COLOR.ink : i === index ? COLOR.highlighter : COLOR.paperLine,
              }}
            />
          ))}
        </div>
        <div
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 11,
            color: COLOR.muted,
          }}
        >
          問題 {index + 1} / {questions.length}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "14px 24px 20px" }}>
        <div
          style={{
            background: COLOR.cardWhite,
            borderRadius: 16,
            padding: "18px 18px 20px",
            borderLeft: `4px solid ${COLOR.pen}`,
            boxShadow: "0 6px 18px -10px rgba(35,42,68,0.2)",
            marginBottom: 16,
          }}
        >
          <div
            style={{
              fontFamily: "'Kalam', cursive",
              fontWeight: 700,
              fontSize: 18,
              color: COLOR.ink,
              lineHeight: 1.5,
            }}
          >
            {q.question}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {q.options.map((opt, i) => {
            const isSelected = selected === i;
            const isCorrectOpt = i === q.correctIndex;
            let bg = COLOR.cardWhite;
            let border = COLOR.paperLine;
            let textColor = COLOR.ink;

            if (selected !== null) {
              if (isCorrectOpt) {
                bg = COLOR.correctSoft;
                border = COLOR.correct;
              } else if (isSelected && !isCorrectOpt) {
                bg = COLOR.penSoft;
                border = COLOR.pen;
              }
            }

            return (
              <button
                key={i}
                onClick={() => handleSelect(i)}
                disabled={selected !== null}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  textAlign: "left",
                  padding: "13px 14px",
                  borderRadius: 12,
                  border: `1.5px solid ${border}`,
                  background: bg,
                  cursor: selected === null ? "pointer" : "default",
                  fontFamily: "'IBM Plex Sans JP', sans-serif",
                  fontSize: 13.5,
                  color: textColor,
                }}
              >
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    border: `1.5px solid ${
                      selected !== null && isCorrectOpt ? COLOR.correct : selected !== null && isSelected ? COLOR.pen : COLOR.inkSoft
                    }`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 11,
                    fontWeight: 600,
                    flexShrink: 0,
                    background:
                      selected !== null && isCorrectOpt
                        ? COLOR.correct
                        : selected !== null && isSelected
                        ? COLOR.pen
                        : "transparent",
                    color: selected !== null && (isCorrectOpt || isSelected) ? "#fff" : COLOR.inkSoft,
                  }}
                >
                  {selected !== null && isCorrectOpt ? <Check size={13} /> : selected !== null && isSelected ? <X size={13} /> : letters[i]}
                </span>
                <span style={{ flex: 1 }}>{opt}</span>
              </button>
            );
          })}
        </div>

        {selected !== null && (
          <div
            style={{
              marginTop: 14,
              padding: "12px 14px",
              borderRadius: 12,
              background: COLOR.highlighterSoft,
              fontFamily: "'IBM Plex Sans JP', sans-serif",
              fontSize: 12.5,
              color: COLOR.inkSoft,
              lineHeight: 1.6,
            }}
          >
            <span style={{ fontWeight: 700 }}>解説: </span>
            {q.explanation}
          </div>
        )}
      </div>

      {selected !== null && (
        <div style={{ padding: "0 24px 22px" }}>
          <PrimaryButton onClick={handleNext} icon={<ChevronRight size={17} />}>
            {index + 1 < questions.length ? "次の問題へ" : "結果を見る"}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   結果画面(採点スタンプ)
   ------------------------------------------------------------------ */
function ResultScreen({ record, onRetry, onNewScan }) {
  const correctCount = record.filter((r) => r.isCorrect).length;
  const total = record.length;
  const score = Math.round((correctCount / total) * 100);

  const stampColor = score >= 80 ? COLOR.correct : score >= 50 ? COLOR.highlighter : COLOR.pen;
  const stampLabel = score >= 80 ? "よくできました" : score >= 50 ? "もう少し" : "復習しよう";

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px 24px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 26 }}>
          <div
            style={{
              width: 128,
              height: 128,
              borderRadius: 999,
              border: `5px solid ${stampColor}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "column",
              transform: "rotate(-8deg)",
              marginBottom: 14,
            }}
          >
            <div
              style={{
                fontFamily: "'Kalam', cursive",
                fontWeight: 700,
                fontSize: 34,
                color: stampColor,
                lineHeight: 1,
              }}
            >
              {score}
            </div>
            <div
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: 11,
                color: stampColor,
              }}
            >
              点
            </div>
          </div>
          <div
            style={{
              fontFamily: "'Kalam', cursive",
              fontWeight: 700,
              fontSize: 20,
              color: COLOR.ink,
            }}
          >
            {stampLabel}
          </div>
          <div style={{ fontFamily: "'IBM Plex Sans JP', sans-serif", fontSize: 12.5, color: COLOR.muted, marginTop: 2 }}>
            {total}問中{correctCount}問正解
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {record.map((r, i) => (
            <div
              key={i}
              style={{
                background: COLOR.cardWhite,
                borderRadius: 12,
                padding: "12px 14px",
                borderLeft: `4px solid ${r.isCorrect ? COLOR.correct : COLOR.pen}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontFamily: "'IBM Plex Sans JP', sans-serif",
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: COLOR.ink,
                  marginBottom: 4,
                }}
              >
                <span>Q{i + 1}. {r.question}</span>
                {r.isCorrect ? <Check size={15} color={COLOR.correct} /> : <X size={15} color={COLOR.pen} />}
              </div>
              <div style={{ fontFamily: "'IBM Plex Sans JP', sans-serif", fontSize: 11.5, color: COLOR.muted }}>
                正解: {r.options[r.correctIndex]}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ padding: "0 24px 22px" }}>
        <PrimaryButton onClick={onRetry} icon={<RotateCcw size={16} />}>
          もう一度挑戦する
        </PrimaryButton>
        <button
          onClick={onNewScan}
          style={{
            display: "block",
            width: "100%",
            marginTop: 10,
            background: "none",
            border: "none",
            color: COLOR.inkSoft,
            fontFamily: "'IBM Plex Sans JP', sans-serif",
            fontSize: 12.5,
            fontWeight: 600,
            textDecoration: "underline",
            cursor: "pointer",
          }}
        >
          別の資料をスキャンする
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------
   ルート
   ------------------------------------------------------------------ */
export default function ScanQuizApp() {
  const [screen, setScreen] = useState("home"); // home | scanning | quiz | result
  const [source, setSource] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [record, setRecord] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (document.getElementById("scanquiz-fonts")) return;
    const link = document.createElement("link");
    link.id = "scanquiz-fonts";
    link.rel = "stylesheet";
    link.href = FONT_IMPORT_URL;
    document.head.appendChild(link);
  }, []);

  const runGeneration = useCallback(async (src) => {
    setSource(src);
    setError(null);
    setScreen("scanning");
    try {
      const qs = await generateQuizFromContent(src);
      setQuestions(qs);
      setScreen("quiz");
    } catch (e) {
      setError("もう一度お試しいただくか、別の資料でお試しください。");
    }
  }, []);

  return (
    <div style={{ padding: "24px 12px", background: "#EDEAE0", minHeight: 640 }}>
      <PhoneChrome>
        {screen === "home" && <HomeScreen onStart={runGeneration} />}
        {screen === "scanning" && (
          <ScanningScreen source={source} error={error} onRetry={() => runGeneration(source)} />
        )}
        {screen === "quiz" && questions.length > 0 && (
          <QuizScreen
            questions={questions}
            onFinish={(rec) => {
              setRecord(rec);
              setScreen("result");
            }}
          />
        )}
        {screen === "result" && (
          <ResultScreen
            record={record}
            onRetry={() => {
              setRecord([]);
              setScreen("quiz");
            }}
            onNewScan={() => {
              setScreen("home");
              setQuestions([]);
              setRecord([]);
              setSource(null);
            }}
          />
        )}
      </PhoneChrome>
    </div>
  );
}
