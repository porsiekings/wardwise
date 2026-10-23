import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { addSchool } from "../../actions";
import { ownerClient } from "../../owner";
import { SchoolForm } from "../../school-form";

export default function NewSchoolPage() {
  return (
    <>
      <Link href="/" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to schools
      </Link>
      <h1 className="text-title font-bold">Add a school</h1>
      <Suspense
        fallback={
          <Loading label="Loading the form">
            <FormSkeleton fields={6} />
          </Loading>
        }
      >
        <OwnerOnly>
          <SchoolForm action={addSchool} submitLabel="Add school" />
        </OwnerOnly>
      </Suspense>
    </>
  );
}

async function OwnerOnly({ children }: { children: React.ReactNode }) {
  await ownerClient();
  return children;
}
