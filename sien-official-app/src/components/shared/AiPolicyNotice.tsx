export function AiPolicyNotice() {
  return (
    <div className="mb-5 w-full max-w-2xl rounded-xl border border-orange-200 bg-orange-50/60 p-4 text-left text-sm leading-6 text-slate-700">
      <p className="font-bold text-slate-900">AI技術の利用について</p>
      <p className="mt-2">音源の補正や編集の自動化などにAIを標準で活用します。追加料金の有無にかかわらず、AIの不使用・利用制限を条件とするご依頼はお受けできません。</p>
      <p className="mt-2">お預かりした素材を楽曲・音声生成AIに入力したり、歌声の模倣・生成やAIの学習に利用したりすることはありません。</p>
      <a href="/policy/guidelines#ai-policy" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block py-1 font-semibold text-orange-800 underline underline-offset-4">
        AI利用方針の全文を読む<span className="whitespace-nowrap text-xs">（別タブ）</span>
      </a>
    </div>
  );
}
