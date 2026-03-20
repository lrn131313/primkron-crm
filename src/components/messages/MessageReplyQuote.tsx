interface MessageReplyQuoteProps {
  replyTo: {
    content: string;
    sender_id: string | null;
  } | null;
  senderName?: string;
}

export const MessageReplyQuote = ({ replyTo, senderName }: MessageReplyQuoteProps) => {
  if (!replyTo) return null;

  const truncated =
    replyTo.content.length > 80 ? replyTo.content.slice(0, 80) + '...' : replyTo.content;

  return (
    <div className="border-l-2 border-primary/40 pl-2 py-0.5 mb-1">
      <p className="text-xs text-muted-foreground">
        {senderName && <span className="font-medium">{senderName}: </span>}
        {truncated}
      </p>
    </div>
  );
};
