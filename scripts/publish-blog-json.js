#!/usr/bin/env node
'use strict'

const fs = require('fs')
const path = require('path')

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (!token.startsWith('--')) continue
    const key = token.slice(2)
    const next = argv[i + 1]
    if (!next || next.startsWith('--')) {
      args[key] = true
      continue
    }
    args[key] = next
    i += 1
  }
  return args
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function inlineMarkdownToHtml(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
}

function markdownToHtml(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n')
  const html = []
  let inList = false
  let inOrderedList = false

  const closeLists = () => {
    if (inList) {
      html.push('</ul>')
      inList = false
    }
    if (inOrderedList) {
      html.push('</ol>')
      inOrderedList = false
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()

    if (!line) {
      closeLists()
      continue
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      closeLists()
      const level = heading[1].length
      html.push(`<h${level}>${inlineMarkdownToHtml(heading[2])}</h${level}>`)
      continue
    }

    const ul = line.match(/^-\s+(.+)$/)
    if (ul) {
      if (inOrderedList) {
        html.push('</ol>')
        inOrderedList = false
      }
      if (!inList) {
        html.push('<ul>')
        inList = true
      }
      html.push(`<li>${inlineMarkdownToHtml(ul[1])}</li>`)
      continue
    }

    const ol = line.match(/^\d+\.\s+(.+)$/)
    if (ol) {
      if (inList) {
        html.push('</ul>')
        inList = false
      }
      if (!inOrderedList) {
        html.push('<ol>')
        inOrderedList = true
      }
      html.push(`<li>${inlineMarkdownToHtml(ol[1])}</li>`)
      continue
    }

    closeLists()
    html.push(`<p>${inlineMarkdownToHtml(line)}</p>`)
  }

  closeLists()
  return html.join('\n')
}

function looksLikeHtml(text) {
  return /^\s*</.test(String(text || ''))
}

function getJsonFiles(inputPath) {
  const resolved = path.resolve(process.cwd(), inputPath)
  if (!fs.existsSync(resolved)) {
    throw new Error(`입력 경로가 없습니다: ${resolved}`)
  }

  const stat = fs.statSync(resolved)
  if (stat.isFile()) return [resolved]

  return fs
    .readdirSync(resolved)
    .filter(name => name.toLowerCase().endsWith('.json'))
    .map(name => path.join(resolved, name))
    .sort()
}

function normalizePosts(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  const parsed = JSON.parse(raw)
  const rows = Array.isArray(parsed) ? parsed : [parsed]

  return rows.map((row, index) => {
    if (!row || typeof row !== 'object') {
      throw new Error(`${path.basename(filePath)}:${index} 항목이 객체가 아닙니다.`)
    }
    const title = String(row.title || '').trim()
    const content = row.content != null ? String(row.content) : ''
    const contentPath = row.contentPath != null ? String(row.contentPath).trim() : ''
    let resolvedContent = content
    const keywords = Array.isArray(row.keywords)
      ? row.keywords.map(v => String(v).trim()).filter(Boolean)
      : []

    if (!title) {
      throw new Error(`${path.basename(filePath)}:${index} title 누락`)
    }
    if (!content && !row.contentHtml && !contentPath) {
      throw new Error(`${path.basename(filePath)}:${index} content/contentHtml/contentPath 누락`)
    }

    if (contentPath) {
      const candidatePaths = [
        path.resolve(path.dirname(filePath), contentPath),
        path.resolve(process.cwd(), contentPath),
      ]
      const contentFilePath = candidatePaths.find(candidate => fs.existsSync(candidate))
      if (!contentFilePath) {
        throw new Error(`${path.basename(filePath)}:${index} contentPath 파일 없음: ${candidatePaths.join(' | ')}`)
      }
      resolvedContent = fs.readFileSync(contentFilePath, 'utf8')
    }

    return {
      sourceFile: filePath,
      sourceIndex: index,
      title,
      contentHtml: row.contentHtml
        ? String(row.contentHtml)
        : looksLikeHtml(resolvedContent)
          ? resolvedContent
          : markdownToHtml(resolvedContent),
      keywords,
      scheduledAt: typeof row.scheduledAt === 'string' && row.scheduledAt.trim() ? row.scheduledAt.trim() : undefined,
    }
  })
}

async function publishOne(apiUrl, auth, common, post) {
  const payload = {
    title: post.title,
    contentHtml: post.contentHtml,
    keywords: post.keywords,
    tistoryUrl: common.tistoryUrl,
    kakaoId: auth.kakaoId,
    kakaoPw: auth.kakaoPw,
    postVisibility: common.postVisibility,
    scheduledAt: post.scheduledAt || common.scheduledAt,
  }

  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  let bodyText = ''
  try {
    bodyText = await res.text()
  } catch (_) {}

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}${bodyText ? ` | ${bodyText.slice(0, 400)}` : ''}`)
  }

  let body
  try {
    body = bodyText ? JSON.parse(bodyText) : {}
  } catch (_) {
    body = { raw: bodyText }
  }

  return body
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const input = args.input || 'docs/blog-posts-senior-s2b.json'
  const apiUrl = args.api || process.env.BLOG_PUBLISH_API || 'http://localhost:3554/tistory-automation/publish'
  const tistoryUrl = args.tistoryUrl || process.env.TISTORY_URL
  const kakaoId = args.kakaoId || process.env.KAKAO_ID
  const kakaoPw = args.kakaoPw || process.env.KAKAO_PW
  const postVisibility = args.postVisibility || process.env.POST_VISIBILITY || 'private'
  const scheduledAt =
    args.scheduledAt || process.env.SCHEDULED_AT || '2026-02-26T05:00:00+09:00'
  const dryRun = Boolean(args['dry-run'])
  const limit = args.limit ? Number(args.limit) : undefined
  const startIndex = args.start ? Number(args.start) : 0
  const delayMs = args.delayMs ? Number(args.delayMs) : 300

  if (!tistoryUrl || !kakaoId || !kakaoPw) {
    console.error('필수값 누락: tistoryUrl, kakaoId, kakaoPw (CLI 또는 환경변수)')
    console.error('예시: KAKAO_ID=... KAKAO_PW=... TISTORY_URL=... node scripts/publish-blog-json.js --input docs/blog-posts-senior-s2b.json')
    process.exit(1)
  }

  const files = getJsonFiles(input)
  const allPosts = files.flatMap(normalizePosts)
  const sliced = allPosts.slice(startIndex, limit ? startIndex + limit : undefined)

  if (sliced.length === 0) {
    console.log('업로드할 게시글이 없습니다.')
    return
  }

  console.log(`대상 파일: ${files.length}개`)
  console.log(`업로드 게시글: ${sliced.length}개 (전체 ${allPosts.length}개 중 start=${startIndex}${limit ? `, limit=${limit}` : ''})`)
  console.log(`API: ${apiUrl}`)
  console.log(`티스토리: ${tistoryUrl}`)
  console.log(`공개설정: ${postVisibility}`)
  console.log(`예약발행: ${scheduledAt}`)
  if (dryRun) console.log('DRY RUN 모드: 실제 업로드하지 않습니다.')

  let success = 0
  let fail = 0

  for (let i = 0; i < sliced.length; i += 1) {
    const post = sliced[i]
    const label = `[${i + 1}/${sliced.length}] ${post.title}`
    try {
      if (dryRun) {
        console.log(`${label} -> 준비 완료 (contentHtml ${post.contentHtml.length} chars, keywords ${post.keywords.length})`)
      } else {
        const result = await publishOne(
          apiUrl,
          { kakaoId, kakaoPw },
          { tistoryUrl, postVisibility, scheduledAt },
          post,
        )
        console.log(`${label} -> 성공`)
        if (result && Object.keys(result).length) {
          console.log(`  응답: ${JSON.stringify(result).slice(0, 500)}`)
        }
      }
      success += 1
    } catch (error) {
      fail += 1
      console.error(`${label} -> 실패: ${error.message}`)
    }

    if (!dryRun && delayMs > 0 && i < sliced.length - 1) {
      await new Promise(resolve => setTimeout(resolve, delayMs))
    }
  }

  console.log(`완료: 성공 ${success}개 / 실패 ${fail}개`)
  if (fail > 0) process.exitCode = 1
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
