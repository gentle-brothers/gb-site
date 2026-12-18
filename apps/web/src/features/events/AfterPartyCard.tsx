import { useState } from 'react'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FormCard } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { postAfterPartyNudge, postChatClick, postChatNudge } from './api'
import { useAfterPartyResponse } from './hooks'
import { toKstParts } from './labels'
import { NudgeButton } from './VoteNudge'

/** 참석하지 않은 사람에게 처음에 보여 주는 줄 수 */
const PREVIEW = 3

/** 일정 상세의 뒤풀이 (EVT-02) */
export function AfterPartyCard({ event }: { event: EventDetailDto }) {
  const respond = useAfterPartyResponse()
  const [expanded, setExpanded] = useState(false)
  const { afterParty: party, afterPartyStatus: status } = event
  if (!party || !status) return null

  const { place } = party
  const { attendees } = status
  const all = expanded || status.myResponse === true
  const shown = all ? attendees : attendees.slice(0, PREVIEW)
  const answer = respond.isPending ? respond.variables.attending : status.myResponse
  // 카카오맵 링크 형식이 '이름,위도,경도'라 이름의 쉼표는 뺀다.
  const mapUrl =
    place && `https://map.kakao.com/link/map/${encodeURIComponent(place.name.replaceAll(',', ' '))},${place.lat},${place.lng}`

  return (
    <FormCard title="뒤풀이">
      <div>
        <p className="text-body font-bold break-words">
          {toKstParts(party.startsAt).time}
          {place && ` · ${place.name}`}
        </p>
        <p className="text-caption font-normal break-words text-muted-foreground">
          {place ? place.address : '장소는 아직 정하지 않았어요.'}
        </p>
      </div>
      {mapUrl && (
        <Button variant="outline" nativeButton={false} render={<a href={mapUrl} target="_blank" rel="noreferrer" />}>
          카카오맵으로 열기
        </Button>
      )}

      {status.myResponse === true && party.chatUrl && (
        <Button
          nativeButton={false}
          render={
            <a
              href={party.chatUrl}
              target="_blank"
              rel="noreferrer"
              // 열리는 것을 막지 않도록 기록은 따로 보낸다. 실패해도 괜찮다.
              onClick={() => void postChatClick(event.id).catch(() => undefined)}
            />
          }
        >
          채팅방 들어가기
        </Button>
      )}

      {status.canRespond ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-label font-bold">뒤풀이에 오시나요?</p>
          <ToggleGroup
            variant="outline"
            spacing={2}
            aria-label="뒤풀이 참석"
            className="grid w-full grid-cols-2"
            disabled={respond.isPending}
            value={answer === null ? [] : [answer ? 'yes' : 'no']}
            onValueChange={(value) => value[0] && respond.mutate({ id: event.id, attending: value[0] === 'yes' })}
          >
            <ToggleGroupItem value="yes">참석</ToggleGroupItem>
            <ToggleGroupItem value="no">불참</ToggleGroupItem>
          </ToggleGroup>
          {respond.isError && (
            <p role="alert" className="text-caption text-destructive">
              {respond.error instanceof ApiError && respond.error.status < 500
                ? respond.error.message
                : '저장하지 못했어요. 다시 눌러 주세요.'}
            </p>
          )}
        </div>
      ) : (
        status.myResponse !== null && (
          <p className="text-label font-normal">
            내 응답: <b>{status.myResponse ? '참석' : '불참'}</b>
          </p>
        )
      )}

      <div>
        <p className="pb-1 text-label font-bold">
          참석 {attendees.length}명{' '}
          <span className="font-normal text-muted-foreground">· 불참 {status.absent}명 · 신청한 순서</span>
        </p>
        {attendees.length === 0 ? (
          <p className="text-caption text-muted-foreground">아직 참석한 단원이 없어요.</p>
        ) : (
          <ol>
            {shown.map((member, index) => (
              <li key={index} className="flex min-h-9 items-center gap-2.5 border-t border-border text-label font-normal">
                <span className="w-6 shrink-0 text-right text-caption text-muted-foreground">{index + 1}</span>
                <span className={cn(member.isMe && 'font-bold')}>
                  {[member.name, member.partName].filter(Boolean).join(' · ')}
                </span>
                {member.isMe && <span className="ml-auto text-caption font-bold text-highlight-text">나</span>}
              </li>
            ))}
          </ol>
        )}
        {!all && attendees.length > PREVIEW && (
          <Button variant="ghost" className="w-full" onClick={() => setExpanded(true)}>
            {attendees.length}명 모두 보기
          </Button>
        )}
        {status.canRespond && status.myResponse === true && (
          <p className="pt-2 text-caption text-muted-foreground">
            당일까지 바꿀 수 있어요. 불참으로 바꿨다가 다시 참석하면 맨 뒤 순서가 돼요.
          </p>
        )}
      </div>

      {status.chat && (
        <div className="flex flex-col gap-2.5 border-t border-border pt-3">
          <p className="text-label font-bold">채팅방 안내</p>
          <p className="text-label font-bold">
            링크 누름 {status.chat.clicked}명{' '}
            <span className="font-normal text-muted-foreground">· 안 누름 {status.chat.notClicked.length}명</span>
          </p>
          {status.chat.notClicked.length > 0 && (
            <div>
              <p className="text-caption text-muted-foreground">아직 누르지 않은 참석자</p>
              <ul>
                {status.chat.notClicked.map((member, index) => (
                  <li key={index} className="flex min-h-9 items-center border-t border-border text-label font-normal">
                    {[member.name, member.partName].filter(Boolean).join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <NudgeButton
            send={() => postChatNudge(event.id)}
            last={status.chat.last}
            count={status.chat.notClicked.length}
            label={`안 누른 ${status.chat.notClicked.length}명에게 알림 보내기`}
            target={`아직 채팅방 링크를 누르지 않은 ${status.chat.notClicked.length}명`}
          />
          <p className="text-caption text-muted-foreground">
            뒤풀이 시작 시각({toKstParts(party.startsAt).time})에 참석자에게 자동으로 알려요. 들어왔는지는 앱이
            알 수 없어서 링크를 누른 기록만 보여요.
          </p>
        </div>
      )}

      {status.nudge && (
        <NudgeButton
          send={() => postAfterPartyNudge(event.id)}
          last={status.nudge.last}
          count={status.nudge.waiting}
          label={`뒤풀이 미응답자 ${status.nudge.waiting}명에게 알림 보내기`}
          target={`뒤풀이에 아직 응답하지 않은 ${status.nudge.waiting}명`}
        />
      )}
    </FormCard>
  )
}
