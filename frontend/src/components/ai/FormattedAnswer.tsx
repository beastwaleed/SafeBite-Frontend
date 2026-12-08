import React from "react";
import { StyleSheet, View, Text, TextStyle } from "react-native";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS } from "../../constants/theme";

interface FormattedAnswerProps {
  content: string;
  isError?: boolean;
}

/**
 * Tokenizes inline markdown/rich formatting:
 * - **bold**
 * - *italic* / _italic_
 * - <u>underline</u>
 * - `inline code`
 * - [SRC:...] citation tags
 */
const INLINE_TOKEN_PATTERN =
  "(\\*\\*[^*\\n]+\\*\\*|<u>.*?<\\/u>|`[^`\\n]+`|\\[SRC:[^\\]\\n]+\\]|\\*[^*\\n]+\\*|_[^_\\n]+_)";

function renderInlineTokens(
  text: string,
  baseStyle: TextStyle,
  keyPrefix: string,
  depth = 0
): React.ReactNode[] {
  if (depth > 3 || !text) {
    return [text];
  }

  // Local RegExp per call prevents recursive calls from resetting lastIndex
  const regex = new RegExp(INLINE_TOKEN_PATTERN, "g");
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-${depth}-${match.index}`;

    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      const inner = token.slice(2, -2);
      parts.push(
        <Text key={tokenKey} style={[baseStyle, styles.bold]}>
          {renderInlineTokens(
            inner,
            [baseStyle, styles.bold] as any,
            tokenKey,
            depth + 1
          )}
        </Text>
      );
    } else if (token.startsWith("<u>") && token.endsWith("</u>")) {
      const inner = token.slice(3, -4);
      parts.push(
        <Text key={tokenKey} style={[baseStyle, styles.underline]}>
          {renderInlineTokens(
            inner,
            [baseStyle, styles.underline] as any,
            tokenKey,
            depth + 1
          )}
        </Text>
      );
    } else if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      const inner = token.slice(1, -1);
      parts.push(
        <Text key={tokenKey} style={styles.inlineCode}>
          {" "}
          {inner}{" "}
        </Text>
      );
    } else if (token.startsWith("[SRC:") && token.endsWith("]")) {
      parts.push(
        <Text key={tokenKey} style={styles.citationInlineTag}>
          {" "}
          {token}{" "}
        </Text>
      );
    } else if (
      ((token.startsWith("*") && token.endsWith("*")) ||
        (token.startsWith("_") && token.endsWith("_"))) &&
      token.length > 2
    ) {
      const inner = token.slice(1, -1);
      parts.push(
        <Text key={tokenKey} style={[baseStyle, styles.italic]}>
          {inner}
        </Text>
      );
    } else {
      parts.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export const FormattedAnswer: React.FC<FormattedAnswerProps> = ({
  content,
  isError = false,
}) => {
  if (isError) {
    return <Text style={styles.errorText}>{content}</Text>;
  }

  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];

  lines.forEach((rawLine, index) => {
    const leadingSpaces = rawLine.match(/^(\s*)/)?.[1].length ?? 0;
    const isNested = leadingSpaces >= 2;
    const line = rawLine.trim();

    // Empty line -> vertical spacer
    if (!line) {
      if (blocks.length > 0) {
        blocks.push(<View key={`space-${index}`} style={styles.paragraphGap} />);
      }
      return;
    }

    // Horizontal divider (--- or ***)
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      blocks.push(<View key={`hr-${index}`} style={styles.divider} />);
      return;
    }

    // Headings (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const headingStyle =
        level === 1 ? styles.h1 : level === 2 ? styles.h2 : styles.h3;

      blocks.push(
        <Text key={`h-${index}`} style={headingStyle}>
          {renderInlineTokens(headingText, headingStyle, `h-${index}`)}
        </Text>
      );
      return;
    }

    // Blockquote (> ...)
    if (line.startsWith("> ")) {
      const quoteText = line.slice(2).trim();
      blocks.push(
        <View key={`quote-${index}`} style={styles.blockquote}>
          <Text style={styles.blockquoteText}>
            {renderInlineTokens(quoteText, styles.blockquoteText, `q-${index}`)}
          </Text>
        </View>
      );
      return;
    }

    // Bullet list (- , * , • , – )
    const bulletMatch = line.match(/^[-*•–—]\s+(.+)$/);
    if (bulletMatch) {
      const itemText = bulletMatch[1];
      blocks.push(
        <View
          key={`ul-${index}`}
          style={[styles.listRow, isNested && styles.nestedListRow]}
        >
          <View
            style={[
              styles.bulletDot,
              isNested && styles.nestedBulletDot,
            ]}
          />
          <Text style={styles.listItemText}>
            {renderInlineTokens(itemText, styles.listItemText, `ul-${index}`)}
          </Text>
        </View>
      );
      return;
    }

    // Numbered list (1. , 1) , **1.** )
    const orderedMatch = line.match(/^(?:\*\*)?(\d+)[.)](?:\*\*)?\s+(.+)$/);
    if (orderedMatch) {
      const numLabel = orderedMatch[1];
      const itemText = orderedMatch[2];
      blocks.push(
        <View
          key={`ol-${index}`}
          style={[styles.listRow, isNested && styles.nestedListRow]}
        >
          <View style={styles.orderedBadge}>
            <Text style={styles.orderedBadgeText}>{numLabel}</Text>
          </View>
          <Text style={styles.listItemText}>
            {renderInlineTokens(itemText, styles.listItemText, `ol-${index}`)}
          </Text>
        </View>
      );
      return;
    }

    // Standard paragraph line
    blocks.push(
      <Text key={`p-${index}`} style={styles.paragraph}>
        {renderInlineTokens(line, styles.paragraph, `p-${index}`)}
      </Text>
    );
  });

  return <View style={styles.container}>{blocks}</View>;
};

const styles = StyleSheet.create({
  container: {
    gap: 5,
  },
  paragraphGap: {
    height: SPACING.xs + 2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.xs + 2,
  },
  paragraph: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.md,
    lineHeight: TYPOGRAPHY.lineHeight.md + 2,
    color: COLORS.textPrimary,
  },
  h1: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.lg,
    lineHeight: TYPOGRAPHY.lineHeight.lg,
    color: COLORS.primaryDark,
    marginTop: 6,
    marginBottom: 2,
  },
  h2: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.md + 1,
    lineHeight: TYPOGRAPHY.lineHeight.md + 2,
    color: COLORS.primaryDark,
    marginTop: 5,
    marginBottom: 2,
  },
  h3: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    color: COLORS.textPrimary,
    marginTop: 3,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingLeft: 2,
    paddingVertical: 2,
    gap: 9,
  },
  nestedListRow: {
    paddingLeft: 20,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
    marginTop: 9,
  },
  nestedBulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    marginTop: 9,
  },
  orderedBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.surfaceLightGreen,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
    marginTop: 2,
  },
  orderedBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 11,
    color: COLORS.primaryDark,
  },
  listItemText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.md,
    lineHeight: TYPOGRAPHY.lineHeight.md + 2,
    color: COLORS.textPrimary,
  },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
    backgroundColor: COLORS.surfaceGreenSubtle,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.xs,
    marginVertical: 3,
  },
  blockquoteText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm + 2,
    color: COLORS.primaryDark,
    fontStyle: "italic",
  },
  bold: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  italic: {
    fontStyle: "italic",
  },
  underline: {
    textDecorationLine: "underline",
  },
  inlineCode: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.primaryDark,
    backgroundColor: COLORS.surfaceLightGreen,
  },
  citationInlineTag: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.primary,
    backgroundColor: COLORS.surfaceGreenSubtle,
  },
  errorText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    color: COLORS.error,
  },
});

export default FormattedAnswer;
