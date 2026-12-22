// The portal frame: a slim app bar, a scrolling body, and an optional action bar pinned to the bottom
// (used by booking so "Continue" stays in reach of the thumb on a phone).
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
  LayoutHeader,
} from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { StackItem } from "@astryxdesign/core/Stack";
import { Center } from "@astryxdesign/core/Center";
import { Text } from "@astryxdesign/core/Text";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { HospitalMark } from "../components/Brand";

type SetBar = (bar: ReactNode) => void;
const BarContext = createContext<SetBar>(() => {});
const ScrollContext = createContext<() => void>(() => {});

/** Scrolls the page body back to the top (for a new step of a flow). */
export const useScrollToTop = () => useContext(ScrollContext);

/**
 * Pins `bar` to the bottom of the screen while the calling screen is shown. Pass the values the bar
 * shows or acts on as `deps`, so it updates when they change.
 */
export function useBottomBar(bar: ReactNode, deps: unknown[]) {
  const setBar = useContext(BarContext);
  useLayoutEffect(() => {
    setBar(bar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useLayoutEffect(() => () => setBar(null), [setBar]);
}

/** Page width for the portal body. */
export const PAGE_WIDTH = 1040;

export function PortalShell({
  hospName,
  onHome,
  actions,
  children,
}: {
  hospName: string;
  onHome: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [bar, setBar] = useState<ReactNode>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const toTop = useCallback(() => bodyRef.current?.scrollTo({ top: 0 }), []);
  return (
    <ScrollContext.Provider value={toTop}>
      <BarContext.Provider value={setBar}>
        <VStack height="100dvh">
          <Layout
            height="fill"
            header={
              <LayoutHeader hasDivider padding={2}>
                <Center axis="horizontal">
                  <HStack
                    gap={2}
                    vAlign="center"
                    width="100%"
                    maxWidth={PAGE_WIDTH}
                  >
                    <StackItem size="fill">
                      <ClickableCard
                        label={`${hospName}: home`}
                        variant="transparent"
                        padding={1}
                        onClick={onHome}
                      >
                        <HStack gap={2} vAlign="center">
                          <HospitalMark size={32} />
                          <VStack gap={0}>
                            <Text weight="semibold" maxLines={1}>
                              {hospName}
                            </Text>
                            <Text type="supporting" color="secondary">
                              Patient portal
                            </Text>
                          </VStack>
                        </HStack>
                      </ClickableCard>
                    </StackItem>
                    {actions}
                  </HStack>
                </Center>
              </LayoutHeader>
            }
            content={
              <LayoutContent ref={bodyRef}>
                <Center axis="horizontal" paddingInline={4} paddingBlock={5}>
                  <VStack gap={6} width="100%" maxWidth={PAGE_WIDTH}>
                    {children}
                  </VStack>
                </Center>
              </LayoutContent>
            }
            footer={
              bar ? (
                <LayoutFooter hasDivider padding={3}>
                  <Center axis="horizontal">
                    <VStack width="100%" maxWidth={PAGE_WIDTH}>
                      {bar}
                    </VStack>
                  </Center>
                </LayoutFooter>
              ) : undefined
            }
          />
        </VStack>
      </BarContext.Provider>
    </ScrollContext.Provider>
  );
}
