import React from 'react';
import { useGetPublicHome } from '@workspace/api-client-react';
import { Terminal } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export function FaqPage() {
  const { data: home, isLoading } = useGetPublicHome();

  if (isLoading) {
    return <div className="container mx-auto p-12 flex justify-center"><Terminal className="h-8 w-8 text-primary animate-pulse" /></div>;
  }

  const faqs = home?.faqs || [];

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto px-4 lg:px-8 py-16 text-center max-w-3xl">
          <h1 className="text-4xl font-bold tracking-tight mb-4">Frequently Asked Questions</h1>
          <p className="text-muted-foreground text-lg">
            Answers to common questions about participation, rules, and technical requirements.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 lg:px-8 py-16 max-w-3xl">
        {faqs.length === 0 ? (
          <div className="text-center text-muted-foreground py-12">
            FAQ content is currently being updated.
          </div>
        ) : (
          <Accordion type="single" collapsible className="w-full">
            {faqs.map((faq, index) => (
              <AccordionItem key={index} value={`item-${index}`} className="border-b border-border py-2">
                <AccordionTrigger className="text-left text-lg font-semibold hover:text-primary transition-colors">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed text-base">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </div>
  );
}
